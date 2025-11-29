/**
 * Statistics calculation utilities
 */

const fs = require('fs');

/**
 * Common network speed presets (in Mbps)
 */
const NETWORK_PRESETS = {
  '2g': 0.1,        // 2G mobile
  '3g': 1.5,        // 3G mobile
  '4g': 20,         // 4G LTE
  '5g': 100,        // 5G
  'slow': 1,        // Slow broadband
  'average': 10,    // Average broadband (default)
  'fast': 50,       // Fast broadband
  'fiber': 100      // Fiber connection
};

/**
 * Estimate load time for a file
 * @param {number} fileSizeBytes - File size in bytes
 * @param {number} networkSpeedMbps - Network speed in Mbps
 * @returns {string} Estimated load time in seconds
 */
function estimateLoadTime(fileSizeBytes, networkSpeedMbps = 10) {
  const fileSizeMegabits = (fileSizeBytes * 8) / (1024 * 1024);
  return (fileSizeMegabits / networkSpeedMbps).toFixed(2);
}

/**
 * Parse network speed from string or number
 * @param {string|number} speed - Network speed (preset name, number, or string with unit)
 * @returns {number|null} Speed in Mbps, or null to skip load time calculation
 */
function parseNetworkSpeed(speed) {
  if (speed === false || speed === 'none' || speed === 'off') {
    return null; // Skip load time calculation
  }
  
  if (typeof speed === 'number') {
    return speed;
  }
  
  if (typeof speed === 'string') {
    // Check if it's a preset
    const preset = NETWORK_PRESETS[speed.toLowerCase()];
    if (preset !== undefined) {
      return preset;
    }
    
    // Try to parse as number
    const parsed = parseFloat(speed);
    if (!isNaN(parsed)) {
      return parsed;
    }
  }
  
  // Default to average broadband
  return 10;
}

/**
 * Calculate compression savings and statistics
 * @param {string} inputPath - Input file path
 * @param {string} outputPath - Output file path
 * @param {Object} options - Options for stats calculation
 * @param {number|string|boolean} options.networkSpeed - Network speed in Mbps, preset name, or false to disable
 * @returns {Object} Statistics object
 */
function calculateSavings(inputPath, outputPath, options = {}) {
  const inputSize = fs.statSync(inputPath).size;
  const outputSize = fs.statSync(outputPath).size;
  const savings = (((inputSize - outputSize) / inputSize) * 100).toFixed(2);

  const networkSpeed = parseNetworkSpeed(options.networkSpeed);
  
  // If network speed is null, skip load time calculations
  if (networkSpeed === null) {
    return {
      inputSize,
      outputSize,
      savings,
      originalLoadTime: null,
      compressedLoadTime: null,
      loadTimeImprovement: null,
      networkSpeed: null
    };
  }

  const originalLoadTime = estimateLoadTime(inputSize, networkSpeed);
  const compressedLoadTime = estimateLoadTime(outputSize, networkSpeed);
  const loadTimeImprovement = (originalLoadTime - compressedLoadTime).toFixed(2);

  return {
    inputSize,
    outputSize,
    savings,
    originalLoadTime,
    compressedLoadTime,
    loadTimeImprovement,
    networkSpeed
  };
}

module.exports = {
  estimateLoadTime,
  calculateSavings,
  parseNetworkSpeed,
  NETWORK_PRESETS
};

