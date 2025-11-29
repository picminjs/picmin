/**
 * Dry-run mode for previewing compression operations
 * Shows what would happen without actually compressing
 */

const fs = require('fs');
const path = require('path');
const { glob } = require('glob');
const sharp = require('sharp');

const { isSupportedImage } = require('./utils/fileUtils');
const { NETWORK_PRESETS, parseNetworkSpeed, estimateLoadTime } = require('./utils/statsUtils');
const { applyQualityPreset } = require('./presets');
const { COMPRESSION_RATIOS } = require('./constants');

/**
 * Format file size for display
 * @param {number} bytes - Size in bytes
 * @returns {string} Formatted size
 */
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Estimate compressed size based on format and quality
 * This is a rough estimate based on typical compression ratios
 * @param {number} originalSize - Original file size
 * @param {string} inputFormat - Input format
 * @param {string} outputFormat - Output format  
 * @param {number} quality - Quality level
 * @param {string} compressionType - lossy or lossless
 * @returns {Object} Estimated size info
 */
function estimateCompressedSize(originalSize, inputFormat, outputFormat, quality, compressionType) {
  // Add tiff if not in shared constants (extended format)
  const ratios = {
    ...COMPRESSION_RATIOS,
    'tiff': { lossy: 0.9, lossless: 0.95 }
  };
  
  const formatRatios = ratios[outputFormat] || { lossy: 0.5, lossless: 0.8 };
  const baseRatio = compressionType === 'lossless' ? formatRatios.lossless : formatRatios.lossy;
  
  // Adjust ratio based on quality (higher quality = larger file)
  const qualityFactor = compressionType === 'lossy' ? (quality / 100) * 0.5 + 0.5 : 1;
  const ratio = baseRatio * qualityFactor;
  
  const estimatedSize = Math.round(originalSize * ratio);
  const estimatedSavings = (((originalSize - estimatedSize) / originalSize) * 100).toFixed(1);
  
  return {
    estimatedSize,
    estimatedSavings,
    ratio,
    isEstimate: true
  };
}

/**
 * Get image metadata
 * @param {string} filePath - Path to image
 * @returns {Promise<Object>} Image metadata
 */
async function getImageMetadata(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    
    if (ext === '.svg') {
      const content = fs.readFileSync(filePath, 'utf8');
      const widthMatch = content.match(/width="(\d+)"/);
      const heightMatch = content.match(/height="(\d+)"/);
      return {
        width: widthMatch ? parseInt(widthMatch[1]) : null,
        height: heightMatch ? parseInt(heightMatch[1]) : null,
        format: 'svg'
      };
    }
    
    const metadata = await sharp(filePath).metadata();
    return {
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      hasAlpha: metadata.hasAlpha,
      isAnimated: metadata.pages > 1
    };
  } catch (error) {
    return { error: error.message };
  }
}

/**
 * Analyze a single file for dry run
 * @param {string} inputPath - Input file path
 * @param {string} outputPath - Output directory
 * @param {Object} options - Compression options
 * @returns {Promise<Object>} Analysis result
 */
async function analyzeFile(inputPath, outputPath, options = {}) {
  options = applyQualityPreset(options);
  
  const {
    convertTo = 'jpeg',
    quality = 80,
    compressionType = 'lossy',
    resize,
    crop,
    networkSpeed = 'average'
  } = options;
  
  const stats = fs.statSync(inputPath);
  const inputExt = path.extname(inputPath).toLowerCase().slice(1);
  const outputFileName = path.basename(inputPath, path.extname(inputPath)) + '.' + convertTo;
  const outputFilePath = path.join(outputPath, outputFileName);
  
  const metadata = await getImageMetadata(inputPath);
  const estimate = estimateCompressedSize(stats.size, inputExt, convertTo, quality, compressionType);
  
  // Calculate dimensions after resize/crop
  let finalWidth = metadata.width;
  let finalHeight = metadata.height;
  
  if (resize) {
    if (resize.width && resize.height) {
      finalWidth = resize.width;
      finalHeight = resize.height;
    } else if (resize.width) {
      const ratio = resize.width / metadata.width;
      finalWidth = resize.width;
      finalHeight = Math.round(metadata.height * ratio);
    } else if (resize.height) {
      const ratio = resize.height / metadata.height;
      finalHeight = resize.height;
      finalWidth = Math.round(metadata.width * ratio);
    }
  }
  
  if (crop) {
    finalWidth = crop.width;
    finalHeight = crop.height;
  }
  
  // Network speed calculation
  const speed = parseNetworkSpeed(networkSpeed);
  let loadTimeInfo = null;
  if (speed !== null) {
    loadTimeInfo = {
      networkSpeed: speed,
      originalLoadTime: estimateLoadTime(stats.size, speed),
      estimatedLoadTime: estimateLoadTime(estimate.estimatedSize, speed)
    };
  }
  
  return {
    inputPath,
    outputPath: outputFilePath,
    inputSize: stats.size,
    inputSizeFormatted: formatSize(stats.size),
    estimatedOutputSize: estimate.estimatedSize,
    estimatedOutputSizeFormatted: formatSize(estimate.estimatedSize),
    estimatedSavings: estimate.estimatedSavings,
    inputFormat: inputExt,
    outputFormat: convertTo,
    inputDimensions: metadata.width && metadata.height ? `${metadata.width}x${metadata.height}` : 'unknown',
    outputDimensions: finalWidth && finalHeight ? `${finalWidth}x${finalHeight}` : 'unknown',
    willResize: !!resize,
    willCrop: !!crop,
    compressionType,
    quality,
    loadTimeInfo,
    isEstimate: true
  };
}

/**
 * Analyze multiple files for dry run
 * @param {string|string[]} inputPaths - Input paths (directory, glob, or array)
 * @param {string} outputPath - Output directory
 * @param {Object} options - Compression options
 * @returns {Promise<Object>} Analysis results
 */
async function analyzeFiles(inputPaths, outputPath, options = {}) {
  let files = [];
  
  if (Array.isArray(inputPaths)) {
    files = inputPaths;
  } else if (typeof inputPaths === 'string') {
    if (inputPaths.includes('*') || inputPaths.includes('?')) {
      files = await glob(inputPaths, { absolute: true });
    } else {
      const stat = fs.statSync(inputPaths);
      if (stat.isDirectory()) {
        const entries = fs.readdirSync(inputPaths);
        files = entries
          .filter(f => isSupportedImage(f))
          .map(f => path.join(inputPaths, f));
      } else {
        files = [inputPaths];
      }
    }
  }
  
  files = files.filter(f => isSupportedImage(f));
  
  const results = await Promise.all(
    files.map(file => analyzeFile(file, outputPath, options).catch(err => ({
      inputPath: file,
      error: err.message
    })))
  );
  
  // Calculate totals
  const successful = results.filter(r => !r.error);
  const totalInputSize = successful.reduce((sum, r) => sum + r.inputSize, 0);
  const totalEstimatedOutputSize = successful.reduce((sum, r) => sum + r.estimatedOutputSize, 0);
  const totalEstimatedSavings = totalInputSize > 0 
    ? (((totalInputSize - totalEstimatedOutputSize) / totalInputSize) * 100).toFixed(1)
    : 0;
  
  return {
    files: results,
    summary: {
      totalFiles: files.length,
      analyzedFiles: successful.length,
      errorFiles: results.length - successful.length,
      totalInputSize,
      totalInputSizeFormatted: formatSize(totalInputSize),
      totalEstimatedOutputSize,
      totalEstimatedOutputSizeFormatted: formatSize(totalEstimatedOutputSize),
      totalEstimatedSavings,
      isEstimate: true
    }
  };
}

/**
 * Format dry run results for console output
 * @param {Object} analysis - Analysis results
 * @param {boolean} verbose - Show detailed info
 * @returns {string} Formatted output
 */
function formatDryRunOutput(analysis, verbose = false) {
  const lines = [];
  
  lines.push('\n🔍 DRY RUN - No files will be modified\n');
  lines.push('─'.repeat(60));
  
  if (verbose) {
    for (const file of analysis.files) {
      if (file.error) {
        lines.push(`\n❌ ${path.basename(file.inputPath)}: ${file.error}`);
        continue;
      }
      
      lines.push(`\n📄 ${path.basename(file.inputPath)}`);
      lines.push(`   Format: ${file.inputFormat.toUpperCase()} → ${file.outputFormat.toUpperCase()}`);
      lines.push(`   Size: ${file.inputSizeFormatted} → ~${file.estimatedOutputSizeFormatted} (~${file.estimatedSavings}% savings)`);
      lines.push(`   Dimensions: ${file.inputDimensions}${file.willResize ? ` → ${file.outputDimensions}` : ''}`);
      lines.push(`   Quality: ${file.quality} (${file.compressionType})`);
      
      if (file.loadTimeInfo) {
        lines.push(`   Load time @ ${file.loadTimeInfo.networkSpeed} Mbps: ${file.loadTimeInfo.originalLoadTime}s → ~${file.loadTimeInfo.estimatedLoadTime}s`);
      }
    }
  } else {
    // Compact output
    for (const file of analysis.files) {
      if (file.error) {
        lines.push(`  ❌ ${path.basename(file.inputPath)}: ${file.error}`);
      } else {
        lines.push(`  📄 ${path.basename(file.inputPath)}: ${file.inputSizeFormatted} → ~${file.estimatedOutputSizeFormatted} (~${file.estimatedSavings}%)`);
      }
    }
  }
  
  lines.push('\n' + '─'.repeat(60));
  lines.push('\n📊 Summary:');
  lines.push(`   Files to process: ${analysis.summary.analyzedFiles}${analysis.summary.errorFiles > 0 ? ` (${analysis.summary.errorFiles} errors)` : ''}`);
  lines.push(`   Total input size: ${analysis.summary.totalInputSizeFormatted}`);
  lines.push(`   Estimated output size: ~${analysis.summary.totalEstimatedOutputSizeFormatted}`);
  lines.push(`   Estimated savings: ~${analysis.summary.totalEstimatedSavings}%`);
  lines.push('\n⚠️  Note: Estimates are approximations. Actual results may vary.');
  lines.push('');
  
  return lines.join('\n');
}

module.exports = {
  analyzeFile,
  analyzeFiles,
  formatDryRunOutput,
  estimateCompressedSize,
  formatSize,
  getImageMetadata
};
