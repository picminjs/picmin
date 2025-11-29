const { expect } = require('chai');
const path = require('path');
const fs = require('fs');
const { 
  WorkerPool, 
  getPool, 
  shutdownPool,
  DEFAULT_POOL_SIZE 
} = require('../src/lib/workerPool');
const { compressImages } = require('../src/lib/compressor');

describe('WorkerPool Module', function () {
  this.timeout(30000);

  const inputDir = path.resolve(__dirname, 'assets');
  const outputDir = path.resolve(__dirname, 'worker-output');

  before(() => {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  });

  after(async () => {
    await shutdownPool();
    fs.rmSync(outputDir, { recursive: true, force: true });
  });

  describe('DEFAULT_POOL_SIZE', () => {
    it('should be at least 1', () => {
      expect(DEFAULT_POOL_SIZE).to.be.at.least(1);
    });

    it('should be based on CPU cores', () => {
      const os = require('os');
      const expected = Math.max(1, os.cpus().length - 1);
      expect(DEFAULT_POOL_SIZE).to.equal(expected);
    });
  });

  describe('WorkerPool', () => {
    let pool;

    afterEach(async () => {
      if (pool) {
        await pool.shutdown();
        pool = null;
      }
    });

    it('should create a pool with specified size', () => {
      pool = new WorkerPool(2);
      
      expect(pool.size).to.equal(2);
      expect(pool.workers).to.be.an('array').that.is.empty;
      expect(pool.queue).to.be.an('array').that.is.empty;
      expect(pool.isShutdown).to.be.false;
    });

    it('should create a pool with default size', () => {
      pool = new WorkerPool();
      
      expect(pool.size).to.equal(DEFAULT_POOL_SIZE);
    });

    describe('initialize()', () => {
      it('should create worker threads', () => {
        pool = new WorkerPool(2);
        pool.initialize();
        
        expect(pool.workers).to.have.lengthOf(2);
      });

      it('should not reinitialize if already initialized', () => {
        pool = new WorkerPool(2);
        pool.initialize();
        pool.initialize(); // Second call
        
        expect(pool.workers).to.have.lengthOf(2);
      });
    });

    describe('submit()', () => {
      it('should return a promise', () => {
        pool = new WorkerPool(1);
        pool.initialize();
        
        const promise = pool.submit({
          inputPath: path.join(inputDir, 'img.jpg'),
          outputFilePath: path.join(outputDir, 'submit-test.webp'),
          convertTo: 'webp',
          quality: 80,
          compressionType: 'lossy',
          progressive: true,
          useMozjpeg: false,
          stripMetadata: true
        });
        
        expect(promise).to.be.a('promise');
      });

      it('should reject if pool is shut down', async () => {
        pool = new WorkerPool(1);
        await pool.shutdown();
        
        try {
          await pool.submit({ test: true });
          expect.fail('Should have thrown');
        } catch (err) {
          expect(err.message).to.include('shut down');
        }
      });
    });

    describe('stats', () => {
      it('should provide pool statistics', () => {
        pool = new WorkerPool(3);
        pool.initialize();
        
        const stats = pool.stats;
        
        expect(stats).to.have.property('size').that.equals(3);
        expect(stats).to.have.property('active').that.equals(0);
        expect(stats).to.have.property('queued').that.equals(0);
        expect(stats).to.have.property('total').that.equals(0);
      });
    });

    describe('shutdown()', () => {
      it('should terminate all workers', async () => {
        pool = new WorkerPool(2);
        pool.initialize();
        
        expect(pool.workers).to.have.lengthOf(2);
        
        await pool.shutdown();
        
        expect(pool.workers).to.be.empty;
        expect(pool.isShutdown).to.be.true;
      });

      it('should force shutdown when requested', async () => {
        pool = new WorkerPool(2);
        pool.initialize();
        
        await pool.shutdown(true);
        
        expect(pool.workers).to.be.empty;
      });
    });
  });

  describe('getPool()', () => {
    afterEach(async () => {
      await shutdownPool();
    });

    it('should return a singleton pool', () => {
      const pool1 = getPool();
      const pool2 = getPool();
      
      expect(pool1).to.equal(pool2);
    });

    it('should create pool with specified size', () => {
      const pool = getPool(4);
      
      expect(pool.size).to.equal(4);
    });
  });

  describe('shutdownPool()', () => {
    it('should shutdown the global pool', async () => {
      const pool = getPool(2);
      pool.initialize();
      
      await shutdownPool();
      
      // Next call should create a new pool
      const newPool = getPool(3);
      expect(newPool.size).to.equal(3);
      expect(newPool.isShutdown).to.be.false;
      
      await shutdownPool();
    });

    it('should handle multiple shutdown calls', async () => {
      await shutdownPool();
      await shutdownPool();
      // Should not throw
    });
  });

  describe('Integration: compressImages with worker pool', () => {
    afterEach(async () => {
      await shutdownPool();
    });

    it('should compress images using worker pool', async () => {
      const files = [
        path.join(inputDir, 'img.jpg'),
        path.join(inputDir, 'img1.jpg')
      ];
      
      const results = await compressImages(files, outputDir, {
        convertTo: 'webp',
        quality: 80,
        useWorkerPool: true,
        workerPoolSize: 2
      });

      expect(results).to.be.an('array').with.lengthOf(2);
      
      results.forEach(result => {
        expect(result).to.have.property('inputFileName');
        if (!result.error) {
          expect(result).to.have.property('inputSize').that.is.a('number');
          expect(result).to.have.property('outputSize').that.is.a('number');
          expect(result).to.have.property('savings').that.is.a('string');
        }
      });
    });

    it('should fall back to sequential processing for single file', async () => {
      const files = [path.join(inputDir, 'img.jpg')];
      
      const results = await compressImages(files, outputDir, {
        convertTo: 'jpeg',
        quality: 85,
        useWorkerPool: true
      });

      expect(results).to.be.an('array').with.lengthOf(1);
      expect(results[0]).to.have.property('inputFileName');
    });

    it('should use sequential processing when worker pool disabled', async () => {
      const files = [
        path.join(inputDir, 'img.jpg'),
        path.join(inputDir, 'img1.jpg')
      ];
      
      const results = await compressImages(files, outputDir, {
        convertTo: 'png',
        quality: 90,
        useWorkerPool: false
      });

      expect(results).to.be.an('array').with.lengthOf(2);
    });
  });
});
