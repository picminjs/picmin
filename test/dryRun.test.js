const { expect } = require('chai');
const fs = require('fs');
const path = require('path');
const { 
  analyzeFile, 
  analyzeFiles, 
  formatDryRunOutput,
  estimateCompressedSize,
  formatSize
} = require('../src/lib/dryRun');

describe('DryRun Module', function () {
  this.timeout(15000);

  const inputDir = path.resolve(__dirname, 'assets');
  const outputDir = path.resolve(__dirname, 'dryrun-output');

  before(() => {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  });

  after(() => {
    fs.rmSync(outputDir, { recursive: true, force: true });
  });

  describe('formatSize()', () => {
    it('should format bytes correctly', () => {
      expect(formatSize(500)).to.equal('500 B');
      expect(formatSize(1024)).to.equal('1.00 KB');
      expect(formatSize(1536)).to.equal('1.50 KB');
      expect(formatSize(1048576)).to.equal('1.00 MB');
      expect(formatSize(1572864)).to.equal('1.50 MB');
    });

    it('should handle zero bytes', () => {
      expect(formatSize(0)).to.equal('0 B');
    });
  });

  describe('estimateCompressedSize()', () => {
    it('should estimate JPEG compression', () => {
      const result = estimateCompressedSize(100000, 'png', 'jpeg', 80, 'lossy');
      
      expect(result).to.have.property('estimatedSize').that.is.a('number');
      expect(result).to.have.property('estimatedSavings').that.is.a('string');
      expect(result).to.have.property('isEstimate').to.be.true;
      expect(result.estimatedSize).to.be.lessThan(100000);
    });

    it('should estimate WebP compression', () => {
      const result = estimateCompressedSize(100000, 'jpeg', 'webp', 80, 'lossy');
      
      expect(result.estimatedSize).to.be.lessThan(100000);
      expect(parseFloat(result.estimatedSavings)).to.be.greaterThan(0);
    });

    it('should estimate AVIF compression (most efficient)', () => {
      const jpegResult = estimateCompressedSize(100000, 'png', 'jpeg', 80, 'lossy');
      const avifResult = estimateCompressedSize(100000, 'png', 'avif', 80, 'lossy');
      
      // AVIF should generally produce smaller estimates
      expect(avifResult.estimatedSize).to.be.lessThanOrEqual(jpegResult.estimatedSize);
    });

    it('should handle lossless compression', () => {
      const lossyResult = estimateCompressedSize(100000, 'png', 'webp', 80, 'lossy');
      const losslessResult = estimateCompressedSize(100000, 'png', 'webp', 100, 'lossless');
      
      // Lossless should produce larger files
      expect(losslessResult.estimatedSize).to.be.greaterThan(lossyResult.estimatedSize);
    });

    it('should adjust estimate based on quality', () => {
      const lowQuality = estimateCompressedSize(100000, 'png', 'jpeg', 50, 'lossy');
      const highQuality = estimateCompressedSize(100000, 'png', 'jpeg', 95, 'lossy');
      
      // Higher quality should produce larger files
      expect(highQuality.estimatedSize).to.be.greaterThan(lowQuality.estimatedSize);
    });
  });

  describe('analyzeFile()', () => {
    it('should analyze a single image file', async () => {
      const inputPath = path.join(inputDir, 'img.jpg');
      
      const result = await analyzeFile(inputPath, outputDir, {
        convertTo: 'webp',
        quality: 80,
        compressionType: 'lossy'
      });

      expect(result).to.have.property('inputPath').that.equals(inputPath);
      expect(result).to.have.property('inputSize').that.is.a('number');
      expect(result).to.have.property('inputFormat').that.is.a('string');
      expect(result).to.have.property('outputFormat').that.equals('webp');
      expect(result).to.have.property('estimatedOutputSize').that.is.a('number');
      expect(result).to.have.property('estimatedSavings').that.is.a('string');
    });

    it('should include image dimensions', async () => {
      const inputPath = path.join(inputDir, 'img.jpg');
      
      const result = await analyzeFile(inputPath, outputDir, {
        convertTo: 'jpeg',
        quality: 80
      });

      expect(result).to.have.property('inputDimensions').that.is.a('string');
      expect(result.inputDimensions).to.not.equal('unknown');
    });

    it('should handle non-existent files gracefully', async () => {
      try {
        await analyzeFile('/non/existent/file.jpg', outputDir, {
          convertTo: 'webp'
        });
        expect.fail('Should have thrown');
      } catch (err) {
        expect(err.message).to.include('ENOENT');
      }
    });
  });

  describe('analyzeFiles()', () => {
    it('should analyze multiple image files', async () => {
      const files = [
        path.join(inputDir, 'img.jpg'),
        path.join(inputDir, 'img1.jpg')
      ];
      
      const result = await analyzeFiles(files, outputDir, {
        convertTo: 'webp',
        quality: 80
      });

      expect(result).to.have.property('files').that.is.an('array');
      expect(result.files).to.have.lengthOf(2);
      expect(result).to.have.property('summary').that.is.an('object');
    });

    it('should analyze a directory', async () => {
      const result = await analyzeFiles(inputDir, outputDir, {
        convertTo: 'jpeg',
        quality: 85
      });

      expect(result).to.have.property('files').that.is.an('array').that.is.not.empty;
      expect(result).to.have.property('summary');
    });

    it('should return summary statistics', async () => {
      const result = await analyzeFiles([path.join(inputDir, 'img.jpg')], outputDir, {
        convertTo: 'webp',
        quality: 80
      });

      expect(result.summary).to.have.property('totalInputSize').that.is.a('number');
      expect(result.summary).to.have.property('totalEstimatedOutputSize').that.is.a('number');
      expect(result.summary).to.have.property('analyzedFiles').that.is.a('number');
    });
  });

  describe('formatDryRunOutput()', () => {
    it('should format analysis results as readable output', async () => {
      const result = await analyzeFiles([path.join(inputDir, 'img.jpg')], outputDir, {
        convertTo: 'webp',
        quality: 80
      });

      const output = formatDryRunOutput(result);

      expect(output).to.be.a('string');
      expect(output).to.include('DRY RUN');
      expect(output.length).to.be.greaterThan(0);
    });

    it('should handle empty results', () => {
      const emptyResult = {
        files: [],
        summary: {
          analyzedFiles: 0,
          errorFiles: 0,
          totalInputSize: 0,
          totalEstimatedOutputSize: 0,
          totalInputSizeFormatted: '0 B',
          totalEstimatedOutputSizeFormatted: '0 B',
          totalEstimatedSavings: '0.0'
        }
      };
      
      const output = formatDryRunOutput(emptyResult);

      expect(output).to.be.a('string');
      expect(output).to.include('0');
    });

    it('should include summary totals', async () => {
      const files = [
        path.join(inputDir, 'img.jpg'),
        path.join(inputDir, 'img1.jpg')
      ];
      
      const result = await analyzeFiles(files, outputDir, {
        convertTo: 'jpeg',
        quality: 75
      });

      const output = formatDryRunOutput(result);

      expect(output).to.include('Total');
    });
  });
});
