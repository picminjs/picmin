/**
 * Main image compression module
 * Orchestrates the compression process
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const { glob } = require('glob');
const os = require('os');

const { applyQualityPreset } = require('./presets');
const { isSupportedImage, ensureDirectory, getOutputPath } = require('./utils/fileUtils');
const { calculateSavings } = require('./utils/statsUtils');
const { compressGIF } = require('./engines/gifsicleEngine');
const { compressSVG } = require('./engines/svgoEngine');
const { applyFormatOptions } = require('./formatters/sharpFormatter');
const { generateComparisonPreview } = require('./preview');
const { getPool, shutdownPool } = require('./workerPool');
const { DEFAULT_QUALITY, COMPRESSION_LEVELS } = require('./constants');

/**
 * Compress a single image
 * @param {string} inputPath - Input image path
 * @param {string} outputPath - Output directory path
 * @param {Object} options - Compression options
 * @returns {Promise<Object>} Compression statistics
 */
async function compressImage(inputPath, outputPath, options = {}) {
  // Apply quality preset if specified
  options = applyQualityPreset(options);
  
  const {
    quality,
    compressionLevel,
    convertTo,
    inputFileName,
    generatePreview: shouldGeneratePreview,
    compressionType = 'lossy',
    resize,
    crop,
    useMozjpeg = true,
    stripMetadata = true,
    progressive = true,
    networkSpeed
  } = options;

  if (!convertTo) {
    throw new Error("Please specify the output format using the 'convertTo' option.");
  }

  // Determine final quality
  const finalQuality = determineQuality(quality, compressionLevel, compressionType);

  // Get output file path
  const outputFilePath = getOutputPath(inputPath, outputPath, convertTo, inputFileName);
  const outputDir = path.dirname(outputFilePath);
  ensureDirectory(outputDir);

  const inputFile = inputFileName || path.basename(inputPath);
  const inputFileNameWithoutExt = path.basename(inputFile, path.extname(inputFile));
  const inputExt = path.extname(inputPath).toLowerCase();

  // Handle SVG separately
  if (inputExt === '.svg') {
    if (convertTo !== 'svg') {
      throw new Error('SVG files can only be converted to SVG format');
    }
    await compressSVG(inputPath, outputFilePath, options);
    const stats = calculateSavings(inputPath, outputFilePath, { networkSpeed });
    return { ...stats, inputFileName: inputFile };
  }

  // Handle GIF separately
  if (inputExt === '.gif') {
    await handleGIFCompression(inputPath, outputFilePath, convertTo, finalQuality, resize, crop, compressionType, progressive);
    const stats = calculateSavings(inputPath, outputFilePath, { networkSpeed });
    return { ...stats, inputFileName: inputFile };
  }

  // Handle standard formats with Sharp
  await handleSharpCompression(
    inputPath,
    outputFilePath,
    convertTo,
    finalQuality,
    resize,
    crop,
    stripMetadata,
    compressionType,
    progressive,
    useMozjpeg
  );

  const stats = calculateSavings(inputPath, outputFilePath, { networkSpeed });

  // Generate preview if requested
  if (shouldGeneratePreview) {
    await generateComparisonPreview(inputPath, outputFilePath, outputDir, inputFileNameWithoutExt);
  }

  return { ...stats, inputFileName: inputFile };
}

/**
 * Determine final quality from options
 * @private
 */
function determineQuality(quality, compressionLevel, compressionType) {
  if (quality) return quality;

  if (compressionLevel && compressionType === 'lossy') {
    const level = COMPRESSION_LEVELS[compressionLevel.toLowerCase()];
    if (level === undefined) {
      throw new Error(`Unsupported compression level: ${compressionLevel}. Use: high, medium, or low`);
    }
    return level;
  }

  return compressionType === 'lossy' ? DEFAULT_QUALITY.LOSSY : DEFAULT_QUALITY.LOSSLESS;
}

/**
 * Handle GIF compression
 * @private
 */
async function handleGIFCompression(inputPath, outputFilePath, convertTo, quality, resize, crop, compressionType, progressive) {
  if (convertTo !== 'gif') {
    // Convert GIF to other format using Sharp (first frame only)
    let image = sharp(inputPath, { animated: false });
    
    if (resize) {
      image = image.resize(resize);
    }
    
    if (crop) {
      image = image.extract(crop);
    }
    
    image = applyFormatOptions(image, convertTo, quality, compressionType, progressive);
    await image.toFile(outputFilePath);
  } else {
    // Compress GIF as GIF
    await compressGIF(inputPath, outputFilePath, { quality });
  }
}

/**
 * Handle Sharp-based compression
 * @private
 */
async function handleSharpCompression(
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
) {
  let image = sharp(inputPath);

  // Apply resize if specified
  if (resize) {
    image = image.resize(resize);
  }

  // Apply crop if specified
  if (crop) {
    image = image.extract(crop);
  }

  // Strip metadata if requested
  if (stripMetadata) {
    image = image.withMetadata({ orientation: undefined });
  }

  // For JPEG with mozjpeg, use sharp's built-in mozjpeg encoder
  if ((convertTo === 'jpeg' || convertTo === 'jpg') && useMozjpeg && compressionType === 'lossy') {
    await image.jpeg({ 
      quality, 
      progressive,
      mozjpeg: true 
    }).toFile(outputFilePath);
  } else {
    // Use Sharp for all other formats
    image = applyFormatOptions(image, convertTo, quality, compressionType, progressive);
    await image.toFile(outputFilePath);
  }
}

/**
 * Compress multiple images in batch
 * @param {string|string[]} inputPaths - Array of paths, directory, or glob pattern
 * @param {string} outputPath - Output directory path
 * @param {Object} options - Compression options
 * @returns {Promise<Array>} Array of compression results
 */
async function compressImages(inputPaths, outputPath, options = {}) {
  const { 
    concurrency = 5,
    useWorkerPool = false,
    workerPoolSize = Math.max(1, os.cpus().length - 1)
  } = options;
  
  // Resolve input files
  const files = await resolveInputFiles(inputPaths);

  if (files.length === 0) {
    throw new Error('No images found matching the input criteria.');
  }

  // Use worker pool for parallel processing if enabled
  if (useWorkerPool && files.length > 1) {
    return compressImagesWithWorkerPool(files, outputPath, options, workerPoolSize);
  }

  // Process in batches with concurrency limit (original behavior)
  const results = [];
  for (let i = 0; i < files.length; i += concurrency) {
    const batch = files.slice(i, i + concurrency);
    const promises = batch.map(file => {
      const optionsWithInput = { ...options, inputFileName: path.basename(file) };
      return compressImage(file, outputPath, optionsWithInput).catch(err => ({
        error: err.message,
        inputFileName: path.basename(file)
      }));
    });
    const batchResults = await Promise.all(promises);
    results.push(...batchResults);
  }

  return results;
}

/**
 * Compress images using worker pool for true parallel processing
 * @param {string[]} files - Array of file paths
 * @param {string} outputPath - Output directory
 * @param {Object} options - Compression options
 * @param {number} poolSize - Worker pool size
 * @returns {Promise<Array>} Compression results
 */
async function compressImagesWithWorkerPool(files, outputPath, options, poolSize) {
  // Apply quality preset if specified
  const resolvedOptions = applyQualityPreset(options);
  
  const {
    quality,
    compressionLevel,
    convertTo,
    compressionType = 'lossy',
    resize,
    crop,
    useMozjpeg = true,
    stripMetadata = true,
    progressive = true,
    networkSpeed
  } = resolvedOptions;

  if (!convertTo) {
    throw new Error("Please specify the output format using the 'convertTo' option.");
  }

  // Determine final quality
  const finalQuality = determineQuality(quality, compressionLevel, compressionType);
  
  // Ensure output directory exists
  ensureDirectory(outputPath);

  const pool = getPool(poolSize);
  pool.initialize();

  try {
    const results = await pool.map(files, (file) => {
      const inputFileName = path.basename(file);
      const outputFilePath = getOutputPath(file, outputPath, convertTo, inputFileName);
      
      // Ensure output subdirectory exists
      const outputDir = path.dirname(outputFilePath);
      ensureDirectory(outputDir);

      return {
        inputPath: file,
        outputFilePath,
        convertTo,
        quality: finalQuality,
        resize,
        crop,
        stripMetadata,
        compressionType,
        progressive,
        useMozjpeg,
        networkSpeed
      };
    });

    // Process results and calculate full stats
    return results.map((result, index) => {
      const inputFileName = path.basename(files[index]);
      
      if (result.error) {
        return {
          error: result.error,
          inputFileName
        };
      }

      return {
        ...result,
        inputFileName,
        loadTimeSavings: networkSpeed ? 
          calculateSavings(files[index], getOutputPath(files[index], outputPath, convertTo, inputFileName), { networkSpeed }).loadTimeSavings : 
          undefined
      };
    });
  } finally {
    // Don't shutdown the pool automatically - let caller decide
    // This allows reuse across multiple batch operations
  }
}

/**
 * Resolve input files from various input formats
 * @private
 */
async function resolveInputFiles(inputPaths) {
  if (Array.isArray(inputPaths)) {
    return inputPaths;
  }
  
  if (typeof inputPaths === 'string') {
    // Check if it's a glob pattern
    if (inputPaths.includes('*') || inputPaths.includes('?')) {
      const files = await glob(inputPaths, { absolute: true });
      return files.filter(file => isSupportedImage(file));
    }
    
    // It's a directory path
    const dirEntries = fs.readdirSync(inputPaths);
    return dirEntries
      .filter(file => isSupportedImage(file))
      .map(file => path.join(inputPaths, file));
  }
  
  throw new Error('Invalid inputPaths. Must be an array, directory path, or glob pattern.');
}

module.exports = {
  compressImage,
  compressImages,
  shutdownWorkerPool: shutdownPool
};

