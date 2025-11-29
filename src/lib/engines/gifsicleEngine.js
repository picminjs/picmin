/**
 * GIF compression engine
 * Uses Sharp for GIF optimization (supports animated GIFs)
 */

const sharp = require('sharp');
const { GIF_THRESHOLDS } = require('../constants');

/**
 * Compress GIF using Sharp
 * @param {string} inputPath - Input file path
 * @param {string} outputPath - Output file path
 * @param {Object} options - Compression options
 * @returns {Promise<void>}
 */
async function compressGIF(inputPath, outputPath, options = {}) {
  const { quality = 80, animated = true } = options;
  
  // Calculate effort and colors based on quality thresholds
  // Higher quality = more colors, lower effort (less compression)
  let colors, effort;
  if (quality > GIF_THRESHOLDS.HIGH_QUALITY) {
    colors = 256;
    effort = 4;
  } else if (quality > GIF_THRESHOLDS.MED_QUALITY) {
    colors = 128;
    effort = 7;
  } else {
    colors = 64;
    effort = 10;
  }
  
  await sharp(inputPath, { animated })
    .gif({
      effort,
      colours: colors,  // Sharp uses British spelling
      dither: quality > 70 ? 1.0 : 0.5 // Floyd-Steinberg dithering
    })
    .toFile(outputPath);
}

/**
 * Check if GIF support is available (always true with sharp)
 * @returns {boolean}
 */
function isGifSupported() {
  return true;
}

module.exports = {
  compressGIF,
  isGifSupported
};

