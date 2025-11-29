#!/usr/bin/env node

const { Command } = require('commander');
const { 
  compressImage, 
  compressImages, 
  QUALITY_PRESETS,
  loadConfig,
  generateSampleConfig,
  watchDirectory,
  analyzeFiles,
  formatDryRunOutput,
  NETWORK_PRESETS
} = require('../src/index');
const packageJson = require('../package.json');
const fs = require('fs');
const path = require('path');

const program = new Command();

// Logging utility that respects verbose/silent flags
const logger = {
  silent: false,
  verbose: false,
  
  log(...args) {
    if (!this.silent) console.log(...args);
  },
  
  info(...args) {
    if (!this.silent) console.log(...args);
  },
  
  debug(...args) {
    if (this.verbose && !this.silent) console.log('  [debug]', ...args);
  },
  
  error(...args) {
    console.error(...args);
  },
  
  success(...args) {
    if (!this.silent) console.log(...args);
  }
};

program
  .name('picmin')
  .version(packageJson.version)
  .description('Fast image compression CLI with AVIF, WebP, GIF, SVG support, watch mode, plugins, and more.')
  .option('-v, --verbose', 'Enable verbose output with detailed processing information')
  .option('-s, --silent', 'Suppress all output except errors')
  .option('--config <path>', 'Path to config file')
  .hook('preAction', (thisCommand) => {
    const opts = thisCommand.opts();
    logger.silent = opts.silent || false;
    logger.verbose = opts.verbose || false;
  });

program
  .command('compress <input> <output>')
  .description('Compress a single image.')
  .option('-c, --convert-to <format>', 'Format to convert (jpeg, png, webp, avif, gif, svg, tiff).', 'jpeg')
  .option('-t, --compression-type <type>', 'Compression type (lossy or lossless).', 'lossy')
  .option('-l, --compression-level <level>', 'Compression level (high, medium, low).')
  .option('-q, --quality <quality>', 'Compression quality (1-100).', parseInt)
  .option('--preset <preset>', `Quality preset (${Object.keys(QUALITY_PRESETS).join(', ')}).`)
  .option('-p, --generate-preview', 'Generate before-and-after comparison preview.')
  .option('--no-mozjpeg', 'Disable mozjpeg for JPEG compression.')
  .option('--no-strip-metadata', 'Keep image metadata.')
  .option('--no-progressive', 'Disable progressive JPEG.')
  .option('--network-speed <speed>', 'Network speed for load time estimate (Mbps, or preset: 3g, 4g, slow, average, fast, fiber). Use "off" to disable.', 'average')
  .option('--resize-width <width>', 'Resize width in pixels.', parseInt)
  .option('--resize-height <height>', 'Resize height in pixels.', parseInt)
  .option('--resize-fit <fit>', 'Resize fit mode (cover, contain, fill, inside, outside).', 'inside')
  .option('--crop-left <left>', 'Crop left offset.', parseInt)
  .option('--crop-top <top>', 'Crop top offset.', parseInt)
  .option('--crop-width <width>', 'Crop width.', parseInt)
  .option('--crop-height <height>', 'Crop height.', parseInt)
  .action(async (input, output, options) => {
    try {
      logger.debug(`Input: ${input}`);
      logger.debug(`Output: ${output}`);
      logger.debug(`Options: ${JSON.stringify(options, null, 2)}`);

      // Build compression options
      const compressionOptions = {
        convertTo: options.convertTo,
        compressionType: options.compressionType,
        compressionLevel: options.compressionLevel,
        quality: options.quality,
        preset: options.preset,
        generatePreview: options.generatePreview || false,
        useMozjpeg: options.mozjpeg !== false,
        stripMetadata: options.stripMetadata !== false,
        progressive: options.progressive !== false,
        networkSpeed: options.networkSpeed
      };

      logger.debug(`Compression options: ${JSON.stringify(compressionOptions, null, 2)}`);

      // Add resize options if specified
      if (options.resizeWidth || options.resizeHeight) {
        compressionOptions.resize = {
          fit: options.resizeFit
        };
        if (options.resizeWidth) compressionOptions.resize.width = options.resizeWidth;
        if (options.resizeHeight) compressionOptions.resize.height = options.resizeHeight;
        logger.debug(`Resize options: ${JSON.stringify(compressionOptions.resize)}`);
      }

      // Add crop options if all crop parameters are specified
      if (options.cropLeft !== undefined && options.cropTop !== undefined && 
          options.cropWidth && options.cropHeight) {
        compressionOptions.crop = {
          left: options.cropLeft,
          top: options.cropTop,
          width: options.cropWidth,
          height: options.cropHeight
        };
        logger.debug(`Crop options: ${JSON.stringify(compressionOptions.crop)}`);
      }

      logger.debug('Starting compression...');
      const result = await compressImage(input, output, compressionOptions);
      logger.debug('Compression complete.');

      logger.success(`\n✅ Compressed ${result.inputFileName}:`);
      logger.info(`   Original Size: ${(result.inputSize / 1024).toFixed(2)} KB`);
      logger.info(`   Compressed Size: ${(result.outputSize / 1024).toFixed(2)} KB`);
      logger.info(`   💾 Size Reduced By: ${result.savings}%`);
      
      if (result.originalLoadTime !== null) {
        logger.info(`   ⚡ Load Time @ ${result.networkSpeed} Mbps: ${result.originalLoadTime}s → ${result.compressedLoadTime}s (${result.loadTimeImprovement}s faster)`);
      }

      if (options.generatePreview) {
        logger.info(`   🎨 Comparison preview generated in ${path.join(output, 'previews')}`);
      }
    } catch (err) {
      logger.error('\n❌ Error compressing image:', err.message);
      if (logger.verbose) {
        logger.error(err.stack);
      }
      process.exit(1);
    }
  });

program
  .command('compress-batch <input> <output>')
  .description('Compress multiple images in batch. Input can be a directory or glob pattern (e.g., "src/**/*.{jpg,png}").')
  .option('-c, --convert-to <format>', 'Format to convert (jpeg, png, webp, avif, gif, svg, tiff).', 'jpeg')
  .option('-t, --compression-type <type>', 'Compression type (lossy or lossless).', 'lossy')
  .option('-l, --compression-level <level>', 'Compression level (high, medium, low).')
  .option('-q, --quality <quality>', 'Compression quality (1-100).', parseInt)
  .option('--preset <preset>', `Quality preset (${Object.keys(QUALITY_PRESETS).join(', ')}).`)
  .option('-p, --generate-preview', 'Generate before-and-after comparison previews.')
  .option('--no-mozjpeg', 'Disable mozjpeg for JPEG compression.')
  .option('--no-strip-metadata', 'Keep image metadata.')
  .option('--no-progressive', 'Disable progressive JPEG.')
  .option('--network-speed <speed>', 'Network speed for load time estimate (Mbps, or preset: 3g, 4g, slow, average, fast, fiber). Use "off" to disable.', 'average')
  .option('--resize-width <width>', 'Resize width in pixels.', parseInt)
  .option('--resize-height <height>', 'Resize height in pixels.', parseInt)
  .option('--resize-fit <fit>', 'Resize fit mode (cover, contain, fill, inside, outside).', 'inside')
  .option('-y, --concurrency <number>', 'Number of concurrent processing tasks.', parseInt, 5)
  .option('--parallel', 'Use worker pool for true parallel processing (recommended for large batches).')
  .option('--workers <number>', 'Number of worker threads (default: CPU cores - 1).', parseInt)
  .action(async (input, output, options) => {
    try {
      let inputPaths;
      
      logger.debug(`Input: ${input}`);
      logger.debug(`Output: ${output}`);
      logger.debug(`Options: ${JSON.stringify(options, null, 2)}`);
      
      // Check if input contains glob patterns
      if (input.includes('*') || input.includes('?')) {
        inputPaths = input;
        logger.info(`\n📂 Processing images matching pattern: ${input}`);
      } else {
        // Check if it's a directory or comma-separated list
        try {
          const inputStat = fs.statSync(input);
          if (inputStat.isDirectory()) {
            inputPaths = input;
            logger.info(`\n📂 Processing directory: ${input}`);
          } else {
            inputPaths = [input];
          }
        } catch (err) {
          // Treat as comma-separated list
          inputPaths = input.split(',').map(p => p.trim());
          logger.info(`\n📂 Processing ${inputPaths.length} specified files`);
        }
      }

      // Build compression options
      const compressionOptions = {
        convertTo: options.convertTo,
        compressionType: options.compressionType,
        compressionLevel: options.compressionLevel,
        quality: options.quality,
        preset: options.preset,
        generatePreview: options.generatePreview || false,
        useMozjpeg: options.mozjpeg !== false,
        stripMetadata: options.stripMetadata !== false,
        progressive: options.progressive !== false,
        networkSpeed: options.networkSpeed,
        concurrency: options.concurrency,
        useWorkerPool: options.parallel || false,
        workerPoolSize: options.workers
      };

      if (options.parallel) {
        logger.debug(`Using worker pool with ${options.workers || 'auto'} workers`);
      }

      logger.debug(`Compression options: ${JSON.stringify(compressionOptions, null, 2)}`);

      // Add resize options if specified
      if (options.resizeWidth || options.resizeHeight) {
        compressionOptions.resize = {
          fit: options.resizeFit
        };
        if (options.resizeWidth) compressionOptions.resize.width = options.resizeWidth;
        if (options.resizeHeight) compressionOptions.resize.height = options.resizeHeight;
        logger.debug(`Resize options: ${JSON.stringify(compressionOptions.resize)}`);
      }

      logger.debug('Starting batch compression...');
      const results = await compressImages(inputPaths, output, compressionOptions);
      logger.debug('Batch compression complete.');

      let successCount = 0;
      let errorCount = 0;
      let totalSavings = 0;

      logger.info('\n📊 Results:\n');
      
      results.forEach(result => {
        if (result.error) {
          errorCount++;
          logger.info(`   ❌ ${result.inputFileName}: ${result.error}`);
        } else {
          successCount++;
          totalSavings += parseFloat(result.savings);
          logger.info(`   ✅ ${result.inputFileName}:`);
          logger.info(`      ${(result.inputSize / 1024).toFixed(2)} KB → ${(result.outputSize / 1024).toFixed(2)} KB (${result.savings}% savings)`);
        }
      });

      logger.info(`\n📈 Summary:`);
      logger.info(`   ✅ Successfully compressed: ${successCount}`);
      if (errorCount > 0) {
        logger.info(`   ❌ Failed: ${errorCount}`);
      }
      if (successCount > 0) {
        logger.info(`   💾 Average savings: ${(totalSavings / successCount).toFixed(2)}%`);
      }

      if (options.generatePreview) {
        logger.info(`   🎨 Comparison previews generated in ${path.join(output, 'previews')}`);
      }
    } catch (err) {
      logger.error('\n❌ Error compressing images:', err.message);
      if (logger.verbose) {
        logger.error(err.stack);
      }
      process.exit(1);
    }
  });

program
  .command('presets')
  .description('List available quality presets.')
  .action(() => {
    logger.info('\n🎯 Available Quality Presets:\n');
    Object.entries(QUALITY_PRESETS).forEach(([name, config]) => {
      logger.info(`   ${name}:`);
      logger.info(`      Quality: ${config.quality}`);
      logger.info(`      Description: ${config.description}`);
      if (config.resize) {
        logger.info(`      Resize: ${config.resize.width}x${config.resize.height}`);
      }
      logger.info('');
    });
  });

// Watch command
program
  .command('watch <input> <output>')
  .description('Watch directory for changes and auto-compress images.')
  .option('-c, --convert-to <format>', 'Format to convert (jpeg, png, webp, avif, gif, svg, tiff).', 'jpeg')
  .option('-t, --compression-type <type>', 'Compression type (lossy or lossless).', 'lossy')
  .option('-q, --quality <quality>', 'Compression quality (1-100).', parseInt)
  .option('--preset <preset>', `Quality preset (${Object.keys(QUALITY_PRESETS).join(', ')}).`)
  .option('--no-mozjpeg', 'Disable mozjpeg for JPEG compression.')
  .option('--network-speed <speed>', 'Network speed for load time estimate.', 'average')
  .option('--debounce <ms>', 'Debounce delay in milliseconds.', parseInt, 300)
  .action(async (input, output, options) => {
    try {
      logger.info('\n👁️  Watch Mode Started\n');
      logger.info(`   Watching: ${path.resolve(input)}`);
      logger.info(`   Output: ${path.resolve(output)}`);
      logger.info(`   Format: ${options.convertTo.toUpperCase()}`);
      logger.info('\n   Press Ctrl+C to stop watching.\n');
      logger.info('─'.repeat(50));

      const compressionOptions = {
        convertTo: options.convertTo,
        compressionType: options.compressionType,
        quality: options.quality,
        preset: options.preset,
        useMozjpeg: options.mozjpeg !== false,
        networkSpeed: options.networkSpeed,
        watch: {
          debounceDelay: options.debounce
        }
      };

      const watcher = watchDirectory(input, output, compressionOptions, {
        onReady: (dir) => {
          logger.debug(`Watching directory: ${dir}`);
        },
        onChange: (file) => {
          logger.info(`\n📷 Detected change: ${file}`);
        },
        onProcessed: (file, result) => {
          if (result.error) {
            logger.error(`   ❌ Error: ${result.error}`);
          } else {
            logger.success(`   ✅ Compressed: ${result.savings}% savings`);
            logger.info(`      ${(result.inputSize / 1024).toFixed(2)} KB → ${(result.outputSize / 1024).toFixed(2)} KB`);
          }
        },
        onError: (file, error) => {
          logger.error(`   ❌ Error processing ${file}: ${error.message}`);
        }
      });

      // Handle graceful shutdown
      process.on('SIGINT', () => {
        logger.info('\n\n👋 Stopping watch mode...');
        watcher.close();
        process.exit(0);
      });

      // Keep process alive
      await new Promise(() => {});
    } catch (err) {
      logger.error('\n❌ Error starting watch mode:', err.message);
      process.exit(1);
    }
  });

// Dry run command
program
  .command('dry-run <input> <output>')
  .alias('preview')
  .description('Preview what would happen without actually compressing.')
  .option('-c, --convert-to <format>', 'Format to convert (jpeg, png, webp, avif, gif, svg, tiff).', 'jpeg')
  .option('-t, --compression-type <type>', 'Compression type (lossy or lossless).', 'lossy')
  .option('-q, --quality <quality>', 'Compression quality (1-100).', '80')
  .option('--preset <preset>', `Quality preset (${Object.keys(QUALITY_PRESETS).join(', ')}).`)
  .option('--network-speed <speed>', 'Network speed for load time estimate.', 'average')
  .option('--resize-width <width>', 'Resize width in pixels.')
  .option('--resize-height <height>', 'Resize height in pixels.')
  .action(async (input, output, options) => {
    try {
      const compressionOptions = {
        convertTo: options.convertTo,
        compressionType: options.compressionType,
        quality: parseInt(options.quality, 10) || 80,
        preset: options.preset,
        networkSpeed: options.networkSpeed
      };

      if (options.resizeWidth || options.resizeHeight) {
        compressionOptions.resize = {};
        if (options.resizeWidth) compressionOptions.resize.width = parseInt(options.resizeWidth, 10);
        if (options.resizeHeight) compressionOptions.resize.height = parseInt(options.resizeHeight, 10);
      }

      const analysis = await analyzeFiles(input, output, compressionOptions);
      const formatted = formatDryRunOutput(analysis, logger.verbose);
      logger.info(formatted);
    } catch (err) {
      logger.error('\n❌ Error during dry run:', err.message);
      if (logger.verbose) {
        logger.error(err.stack);
      }
      process.exit(1);
    }
  });

// Init command - create config file
program
  .command('init')
  .description('Create a configuration file in the current directory.')
  .option('--format <format>', 'Config file format (json or js).', 'js')
  .option('-f, --force', 'Overwrite existing config file.')
  .action((options) => {
    const filename = options.format === 'js' ? 'picmin.config.js' : '.picminrc';
    const filepath = path.join(process.cwd(), filename);

    if (fs.existsSync(filepath) && !options.force) {
      logger.error(`\n❌ Config file already exists: ${filename}`);
      logger.info('   Use --force to overwrite.');
      process.exit(1);
    }

    const content = generateSampleConfig(options.format);
    fs.writeFileSync(filepath, content);
    
    logger.success(`\n✅ Created config file: ${filename}`);
    logger.info('\n   Edit the file to customize your compression settings.');
    logger.info('   The CLI will automatically use these settings.');
  });

// Network presets command
program
  .command('network-presets')
  .description('List available network speed presets.')
  .action(() => {
    logger.info('\n🌐 Network Speed Presets:\n');
    Object.entries(NETWORK_PRESETS).forEach(([name, speed]) => {
      logger.info(`   ${name.padEnd(10)} ${speed} Mbps`);
    });
    logger.info('\n   Use with --network-speed <preset> or a custom number (Mbps).');
    logger.info('   Use --network-speed off to disable load time estimates.\n');
  });

program.parse(process.argv);

