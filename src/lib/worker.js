/**
 * Worker thread for image compression
 * Runs in a separate thread for parallel processing
 */

const { parentPort } = require('worker_threads');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const { applyFormatOptions } = require('./formatters/sharpFormatter');
const { compressSVG } = require('./engines/svgoEngine');
const { compressGIF } = require('./engines/gifsicleEngine');

/**
 * Compress a single image (worker version)
 */
async function compressImageWorker(data) {
  const {
    inputPath,
    outputFilePath,
    convertTo,
    quality,
    resize,
    crop,
    stripMetadata,
    compressionType,
    progressive,
    useMozjpeg
  } = data;
  
  const inputExt = path.extname(inputPath).toLowerCase();
  
  // Handle SVG
  if (inputExt === '.svg') {
    if (convertTo !== 'svg') {
      throw new Error('SVG files can only be converted to SVG format');
    }
    await compressSVG(inputPath, outputFilePath, { compressionType });
    return getStats(inputPath, outputFilePath);
  }
  
  // Handle GIF
  if (inputExt === '.gif') {
    if (convertTo === 'gif') {
      await compressGIF(inputPath, outputFilePath, { quality });
    } else {
      // Convert GIF to other format
      let image = sharp(inputPath, { animated: false });
      if (resize) image = image.resize(resize);
      if (crop) image = image.extract(crop);
      image = applyFormatOptions(image, convertTo, quality, compressionType, progressive);
      await image.toFile(outputFilePath);
    }
    return getStats(inputPath, outputFilePath);
  }
  
  // Handle standard formats
  let image = sharp(inputPath);
  
  if (resize) image = image.resize(resize);
  if (crop) image = image.extract(crop);
  if (stripMetadata) image = image.withMetadata({ orientation: undefined });
  
  if ((convertTo === 'jpeg' || convertTo === 'jpg') && useMozjpeg && compressionType === 'lossy') {
    await image.jpeg({ quality, progressive, mozjpeg: true }).toFile(outputFilePath);
  } else {
    image = applyFormatOptions(image, convertTo, quality, compressionType, progressive);
    await image.toFile(outputFilePath);
  }
  
  return getStats(inputPath, outputFilePath);
}

/**
 * Get file statistics
 */
function getStats(inputPath, outputPath) {
  const inputSize = fs.statSync(inputPath).size;
  const outputSize = fs.statSync(outputPath).size;
  const savings = (((inputSize - outputSize) / inputSize) * 100).toFixed(2);
  
  return { inputSize, outputSize, savings };
}

// Listen for messages from main thread
if (parentPort) {
  parentPort.on('message', async (data) => {
    try {
      const result = await compressImageWorker(data);
      parentPort.postMessage({ data: result });
    } catch (error) {
      parentPort.postMessage({ error: error.message });
    }
  });
}

module.exports = { compressImageWorker };
