/**
 * Mozjpeg compression engine
 * Uses Sharp's built-in mozjpeg support for superior JPEG compression
 */

const sharp = require('sharp');

/**
 * Compress JPEG using Sharp's mozjpeg encoder
 * @param {string} inputPath - Input file path
 * @param {string} outputPath - Output file path
 * @param {number} quality - Quality level (1-100)
 * @param {Object} options - Additional options
 * @returns {Promise<void>}
 */
async function compressWithMozjpeg(inputPath, outputPath, quality, options = {}) {
  const { progressive = true } = options;
  
  await sharp(inputPath)
    .jpeg({
      quality,
      progressive,
      mozjpeg: true // Use mozjpeg encoder built into sharp
    })
    .toFile(outputPath);
}

/**
 * Check if mozjpeg is available (always true with modern sharp)
 * @returns {boolean}
 */
function isMozjpegAvailable() {
  return true; // Sharp has built-in mozjpeg support
}

module.exports = {
  compressWithMozjpeg,
  isMozjpegAvailable
};

