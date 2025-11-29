/**
 * picmin
 * Intelligent image compression with support for multiple formats
 * 
 * @module picmin
 */

const { compressImage, compressImages } = require('./lib/compressor');
const { QUALITY_PRESETS } = require('./lib/presets');
const { loadConfig, generateSampleConfig, DEFAULT_CONFIG, CONFIG_FILES } = require('./lib/config');
const { watchDirectory, watchGlob } = require('./lib/watcher');
const { analyzeFile, analyzeFiles, formatDryRunOutput } = require('./lib/dryRun');
const { PluginManager, pluginManager, createPlugin, HOOKS } = require('./lib/plugins');
const { WorkerPool, getPool, shutdownPool, DEFAULT_POOL_SIZE } = require('./lib/workerPool');
const { NETWORK_PRESETS } = require('./lib/utils/statsUtils');
const { SUPPORTED_EXTENSIONS, COMPRESSION_LEVELS } = require('./lib/constants');

// Re-export main API
module.exports = {
  // Core compression
  compressImage,
  compressImages,
  
  // Presets and constants
  QUALITY_PRESETS,
  NETWORK_PRESETS,
  SUPPORTED_EXTENSIONS,
  COMPRESSION_LEVELS,
  
  // Configuration
  loadConfig,
  generateSampleConfig,
  DEFAULT_CONFIG,
  CONFIG_FILES,
  
  // Watch mode
  watchDirectory,
  watchGlob,
  
  // Dry run
  analyzeFile,
  analyzeFiles,
  formatDryRunOutput,
  
  // Plugins
  PluginManager,
  pluginManager,
  createPlugin,
  HOOKS,
  
  // Worker pool
  WorkerPool,
  getPool,
  shutdownPool,
  DEFAULT_POOL_SIZE
};
