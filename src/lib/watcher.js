/**
 * Watch mode for automatic image compression
 * Uses native fs.watch with debouncing for efficiency
 */

const fs = require('fs');
const path = require('path');
const { glob } = require('glob');
const { SUPPORTED_EXTENSIONS_SET } = require('./constants');

/**
 * Simple pattern matcher for ignored paths
 * @param {string} filePath - File path to check
 * @param {string[]} patterns - Glob patterns to match against
 * @returns {boolean} True if file should be ignored
 */
function shouldIgnore(filePath, patterns = []) {
  const normalizedPath = filePath.replace(/\\/g, '/');
  
  for (const pattern of patterns) {
    // Simple glob matching
    const regexPattern = pattern
      .replace(/\*\*/g, '{{GLOBSTAR}}')
      .replace(/\*/g, '[^/]*')
      .replace(/{{GLOBSTAR}}/g, '.*')
      .replace(/\?/g, '.');
    
    const regex = new RegExp(regexPattern);
    if (regex.test(normalizedPath)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Check if file is an image
 * @param {string} filePath - File path
 * @returns {boolean}
 */
function isImageFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_EXTENSIONS_SET.has(ext);
}

/**
 * Create a debounced function
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in ms
 * @returns {Function}
 */
function debounce(fn, delay) {
  const pending = new Map();
  
  return function(key, ...args) {
    if (pending.has(key)) {
      clearTimeout(pending.get(key));
    }
    
    pending.set(key, setTimeout(() => {
      pending.delete(key);
      fn(key, ...args);
    }, delay));
  };
}

/**
 * Watch directory for image changes
 * @param {string} inputDir - Directory to watch
 * @param {string} outputDir - Output directory
 * @param {Object} options - Compression options
 * @param {Object} callbacks - Event callbacks
 * @returns {Object} Watcher control object
 */
function watchDirectory(inputDir, outputDir, options = {}, callbacks = {}) {
  const {
    ignored = ['**/node_modules/**', '**/.git/**'],
    debounceDelay = 300,
    recursive = true
  } = options.watch || {};
  
  const {
    onReady = () => {},
    onAdd = () => {},
    onChange = () => {},
    onError = () => {},
    onProcessed = () => {}
  } = callbacks;
  
  const watchers = new Map();
  let isClosing = false;
  
  // Import compressor dynamically to avoid circular deps
  const { compressImage } = require('./compressor');
  
  /**
   * Process a single file
   */
  const processFile = debounce(async (filePath) => {
    if (isClosing) return;
    
    try {
      // Check if file still exists (might have been deleted quickly)
      if (!fs.existsSync(filePath)) return;
      
      const relativePath = path.relative(inputDir, filePath);
      onChange(relativePath);
      
      const result = await compressImage(filePath, outputDir, {
        ...options,
        inputFileName: path.basename(filePath)
      });
      
      onProcessed(relativePath, result);
    } catch (error) {
      onError(filePath, error);
    }
  }, debounceDelay);
  
  /**
   * Handle file system events
   */
  function handleEvent(eventType, filename, watchedDir) {
    if (isClosing || !filename) return;
    
    const fullPath = path.join(watchedDir, filename);
    
    // Skip non-image files
    if (!isImageFile(fullPath)) return;
    
    // Skip ignored patterns
    if (shouldIgnore(fullPath, ignored)) return;
    
    // Skip output directory
    const resolvedOutput = path.resolve(outputDir);
    if (fullPath.startsWith(resolvedOutput)) return;
    
    processFile(fullPath);
  }
  
  /**
   * Watch a directory recursively
   */
  function watchDir(dir) {
    if (watchers.has(dir)) return;
    
    try {
      const watcher = fs.watch(dir, { persistent: true }, (eventType, filename) => {
        handleEvent(eventType, filename, dir);
      });
      
      watcher.on('error', (error) => {
        onError(dir, error);
      });
      
      watchers.set(dir, watcher);
      
      // Watch subdirectories if recursive
      if (recursive) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            const subDir = path.join(dir, entry.name);
            if (!shouldIgnore(subDir, ignored)) {
              watchDir(subDir);
            }
          }
        }
      }
    } catch (error) {
      onError(dir, error);
    }
  }
  
  // Start watching
  const resolvedInput = path.resolve(inputDir);
  watchDir(resolvedInput);
  
  onReady(resolvedInput);
  
  // Return control object
  return {
    /**
     * Stop watching
     */
    close() {
      isClosing = true;
      for (const [, watcher] of watchers) {
        watcher.close();
      }
      watchers.clear();
    },
    
    /**
     * Get watched directories count
     */
    get watchedCount() {
      return watchers.size;
    },
    
    /**
     * Check if still watching
     */
    get isWatching() {
      return !isClosing && watchers.size > 0;
    }
  };
}

/**
 * Watch with glob pattern
 * @param {string} pattern - Glob pattern
 * @param {string} outputDir - Output directory
 * @param {Object} options - Compression options
 * @param {Object} callbacks - Event callbacks
 * @returns {Promise<Object>} Watcher control object
 */
async function watchGlob(pattern, outputDir, options = {}, callbacks = {}) {
  // Get base directory from pattern
  const baseDir = pattern.split('*')[0].replace(/[/\\]$/, '') || '.';
  
  // Filter function based on glob
  const files = await glob(pattern, { absolute: true });
  const matchedDirs = new Set(files.map(f => path.dirname(f)));
  
  // Watch the base directory with filtering
  return watchDirectory(baseDir, outputDir, {
    ...options,
    watch: {
      ...(options.watch || {}),
      // Add a custom filter based on glob matches
      customFilter: (filePath) => {
        // This is a simplified approach - watch all and filter in handler
        return true;
      }
    }
  }, callbacks);
}

module.exports = {
  watchDirectory,
  watchGlob,
  isImageFile,
  shouldIgnore,
  SUPPORTED_EXTENSIONS_SET
};
