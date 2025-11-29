/**
 * Worker pool for parallel image processing
 * Uses worker threads for CPU-intensive operations
 */

const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const path = require('path');

/**
 * Default number of workers (CPU cores - 1, minimum 1)
 */
const DEFAULT_POOL_SIZE = Math.max(1, os.cpus().length - 1);

/**
 * Worker pool for parallel processing
 */
class WorkerPool {
  /**
   * Create a new worker pool
   * @param {number} size - Number of workers
   */
  constructor(size = DEFAULT_POOL_SIZE) {
    this.size = size;
    this.workers = [];
    this.queue = [];
    this.activeWorkers = 0;
    this.isShutdown = false;
  }
  
  /**
   * Initialize the worker pool
   */
  initialize() {
    if (this.workers.length > 0) return;
    
    for (let i = 0; i < this.size; i++) {
      this._createWorker();
    }
  }
  
  /**
   * Create a single worker
   * @private
   */
  _createWorker() {
    const workerScript = path.join(__dirname, 'worker.js');
    const worker = new Worker(workerScript);
    
    worker.on('message', (result) => {
      this.activeWorkers--;
      worker.busy = false;  // Mark worker as available
      
      // Find and resolve the pending task
      const taskIndex = this.queue.findIndex(t => t.workerId === worker.threadId);
      if (taskIndex !== -1) {
        const task = this.queue.splice(taskIndex, 1)[0];
        if (result.error) {
          task.reject(new Error(result.error));
        } else {
          task.resolve(result.data);
        }
      }
      
      // Process next item in queue
      this._processQueue();
    });
    
    worker.on('error', (error) => {
      this.activeWorkers--;
      
      // Find and reject the pending task
      const taskIndex = this.queue.findIndex(t => t.workerId === worker.threadId);
      if (taskIndex !== -1) {
        const task = this.queue.splice(taskIndex, 1)[0];
        task.reject(error);
      }
      
      // Replace the dead worker
      if (!this.isShutdown) {
        const index = this.workers.indexOf(worker);
        if (index !== -1) {
          this.workers.splice(index, 1);
          this._createWorker();
        }
      }
    });
    
    worker.busy = false;
    this.workers.push(worker);
  }
  
  /**
   * Process the task queue
   * @private
   */
  _processQueue() {
    if (this.isShutdown) return;
    
    const pendingTasks = this.queue.filter(t => !t.workerId);
    if (pendingTasks.length === 0) return;
    
    const availableWorker = this.workers.find(w => !w.busy);
    if (!availableWorker) return;
    
    const task = pendingTasks[0];
    task.workerId = availableWorker.threadId;
    availableWorker.busy = true;
    this.activeWorkers++;
    
    availableWorker.postMessage(task.data);
  }
  
  /**
   * Submit a task to the pool
   * @param {Object} taskData - Data to pass to worker
   * @returns {Promise<any>} Result from worker
   */
  submit(taskData) {
    return new Promise((resolve, reject) => {
      if (this.isShutdown) {
        reject(new Error('Worker pool is shut down'));
        return;
      }
      
      this.queue.push({
        data: taskData,
        resolve,
        reject,
        workerId: null
      });
      
      this._processQueue();
    });
  }
  
  /**
   * Process multiple items in parallel
   * @param {Array} items - Items to process
   * @param {Function} taskCreator - Function that creates task data from item
   * @returns {Promise<Array>} Results
   */
  async map(items, taskCreator) {
    this.initialize();
    
    const promises = items.map(item => 
      this.submit(taskCreator(item))
        .catch(error => ({ error: error.message, item }))
    );
    
    return Promise.all(promises);
  }
  
  /**
   * Shutdown the pool
   * @param {boolean} force - Force immediate shutdown
   */
  async shutdown(force = false) {
    this.isShutdown = true;
    
    if (force) {
      // Terminate all workers immediately
      for (const worker of this.workers) {
        worker.terminate();
      }
    } else {
      // Wait for pending tasks then terminate
      await Promise.all(
        this.workers.map(worker => worker.terminate())
      );
    }
    
    this.workers = [];
    this.queue = [];
  }
  
  /**
   * Get pool statistics
   */
  get stats() {
    return {
      size: this.size,
      active: this.activeWorkers,
      queued: this.queue.filter(t => !t.workerId).length,
      total: this.queue.length
    };
  }
}

/**
 * Singleton pool instance
 */
let globalPool = null;

/**
 * Get or create the global worker pool
 * @param {number} size - Pool size
 * @returns {WorkerPool}
 */
function getPool(size) {
  if (!globalPool) {
    globalPool = new WorkerPool(size);
  }
  return globalPool;
}

/**
 * Shutdown the global pool
 */
async function shutdownPool() {
  if (globalPool) {
    await globalPool.shutdown();
    globalPool = null;
  }
}

module.exports = {
  WorkerPool,
  getPool,
  shutdownPool,
  DEFAULT_POOL_SIZE
};
