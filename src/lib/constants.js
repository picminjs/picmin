/**
 * Shared constants for picmin
 * Centralizes magic numbers and configuration values
 */

/**
 * Supported image file extensions
 * @type {string[]}
 */
const SUPPORTED_EXTENSIONS = [
  '.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg', '.tiff', '.tif'
];

/**
 * Set of supported extensions for O(1) lookup
 * @type {Set<string>}
 */
const SUPPORTED_EXTENSIONS_SET = new Set(SUPPORTED_EXTENSIONS);

/**
 * Default quality values for compression
 */
const DEFAULT_QUALITY = {
  LOSSY: 75,
  LOSSLESS: 100
};

/**
 * Compression level presets (maps to quality values)
 */
const COMPRESSION_LEVELS = {
  high: 90,
  medium: 70,
  low: 50
};

/**
 * GIF compression thresholds
 * Maps quality ranges to color palette size and optimization effort
 */
const GIF_THRESHOLDS = {
  HIGH_QUALITY: 80,   // Above this: 256 colors, effort 4
  MED_QUALITY: 60     // Above this: 128 colors, effort 7; below: 64 colors, effort 10
};

/**
 * Estimated compression ratios by format
 * Used for dry-run estimations
 */
const COMPRESSION_RATIOS = {
  jpeg: { lossy: 0.15, lossless: 0.7 },
  jpg: { lossy: 0.15, lossless: 0.7 },
  png: { lossy: 0.5, lossless: 0.8 },
  webp: { lossy: 0.12, lossless: 0.6 },
  avif: { lossy: 0.08, lossless: 0.5 },
  gif: { lossy: 0.7, lossless: 0.9 },
  svg: { lossy: 0.6, lossless: 0.6 }
};

module.exports = {
  SUPPORTED_EXTENSIONS,
  SUPPORTED_EXTENSIONS_SET,
  DEFAULT_QUALITY,
  COMPRESSION_LEVELS,
  GIF_THRESHOLDS,
  COMPRESSION_RATIOS
};
