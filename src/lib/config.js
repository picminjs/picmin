/**
 * Configuration file loader
 * Supports .picminrc, .picminrc.json, .picminrc.js, picmin.config.js
 */

const fs = require('fs');
const path = require('path');

const CONFIG_FILES = [
  '.picminrc',
  '.picminrc.json',
  '.picminrc.js',
  'picmin.config.js',
  'picmin.config.cjs'
];

/**
 * Default configuration
 */
const DEFAULT_CONFIG = {
  convertTo: 'jpeg',
  compressionType: 'lossy',
  quality: 80,
  preset: null,
  useMozjpeg: true,
  stripMetadata: true,
  progressive: true,
  networkSpeed: 'average',
  concurrency: 5,
  generatePreview: false,
  resize: null,
  crop: null,
  plugins: [],
  watch: {
    ignored: ['**/node_modules/**', '**/.git/**'],
    persistent: true,
    ignoreInitial: true
  }
};

/**
 * Find configuration file in directory hierarchy
 * @param {string} startDir - Directory to start searching from
 * @returns {string|null} Path to config file or null
 */
function findConfigFile(startDir = process.cwd()) {
  let currentDir = path.resolve(startDir);
  const root = path.parse(currentDir).root;

  while (currentDir !== root) {
    for (const configFile of CONFIG_FILES) {
      const configPath = path.join(currentDir, configFile);
      if (fs.existsSync(configPath)) {
        return configPath;
      }
    }
    currentDir = path.dirname(currentDir);
  }

  return null;
}

/**
 * Load configuration from file
 * @param {string} configPath - Path to config file
 * @returns {Object} Configuration object
 */
function loadConfigFromFile(configPath) {
  const ext = path.extname(configPath);
  
  if (ext === '.js' || ext === '.cjs') {
    // JavaScript config
    delete require.cache[require.resolve(configPath)];
    const config = require(configPath);
    return typeof config === 'function' ? config() : config;
  }
  
  // JSON or rc file
  const content = fs.readFileSync(configPath, 'utf8');
  try {
    return JSON.parse(content);
  } catch (e) {
    throw new Error(`Invalid JSON in config file ${configPath}: ${e.message}`);
  }
}

/**
 * Load and merge configuration
 * @param {Object} cliOptions - Options from CLI
 * @param {string} configPath - Optional explicit config path
 * @returns {Object} Merged configuration
 */
function loadConfig(cliOptions = {}, configPath = null) {
  let fileConfig = {};
  
  // Find and load config file
  const foundConfigPath = configPath || findConfigFile();
  if (foundConfigPath) {
    try {
      fileConfig = loadConfigFromFile(foundConfigPath);
    } catch (e) {
      console.warn(`Warning: Could not load config file: ${e.message}`);
    }
  }
  
  // Merge: defaults < file config < CLI options
  const merged = {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    ...removeUndefined(cliOptions)
  };
  
  // Handle nested objects
  if (fileConfig.watch || cliOptions.watch) {
    merged.watch = {
      ...DEFAULT_CONFIG.watch,
      ...(fileConfig.watch || {}),
      ...(typeof cliOptions.watch === 'object' ? cliOptions.watch : {})
    };
  }
  
  if (fileConfig.resize || cliOptions.resize) {
    merged.resize = {
      ...(fileConfig.resize || {}),
      ...(cliOptions.resize || {})
    };
  }
  
  return merged;
}

/**
 * Remove undefined values from object
 * @private
 */
function removeUndefined(obj) {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Generate a sample config file
 * @param {string} format - 'json' or 'js'
 * @returns {string} Config file content
 */
function generateSampleConfig(format = 'json') {
  if (format === 'js') {
    return `/** @type {import('picmin').Config} */
module.exports = {
  // Output format: jpeg, png, webp, avif, gif, svg, tiff
  convertTo: 'webp',
  
  // Compression settings
  compressionType: 'lossy',  // 'lossy' or 'lossless'
  quality: 80,               // 1-100
  // preset: 'web-optimized', // thumbnail, web-optimized, high-quality, print-quality
  
  // JPEG specific
  useMozjpeg: true,
  progressive: true,
  
  // Metadata
  stripMetadata: true,
  
  // Network speed for load time estimates
  // Presets: '2g', '3g', '4g', '5g', 'slow', 'average', 'fast', 'fiber'
  // Or a number (Mbps), or 'off' to disable
  networkSpeed: 'average',
  
  // Batch processing
  concurrency: 5,
  
  // Resize (optional)
  // resize: {
  //   width: 1920,
  //   height: 1080,
  //   fit: 'inside'  // cover, contain, fill, inside, outside
  // },
  
  // Watch mode settings
  watch: {
    ignored: ['**/node_modules/**', '**/.git/**', '**/output/**'],
    persistent: true,
    ignoreInitial: true
  },
  
  // Plugins (optional)
  // plugins: [
  //   ['plugin-name', { option: value }],
  //   './local-plugin.js'
  // ]
};
`;
  }
  
  // JSON format
  return JSON.stringify({
    convertTo: 'webp',
    compressionType: 'lossy',
    quality: 80,
    useMozjpeg: true,
    progressive: true,
    stripMetadata: true,
    networkSpeed: 'average',
    concurrency: 5,
    watch: {
      ignored: ['**/node_modules/**', '**/.git/**', '**/output/**'],
      persistent: true,
      ignoreInitial: true
    }
  }, null, 2);
}

module.exports = {
  findConfigFile,
  loadConfig,
  loadConfigFromFile,
  generateSampleConfig,
  DEFAULT_CONFIG,
  CONFIG_FILES
};
