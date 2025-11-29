#!/usr/bin/env node

/**
 * Picmin Benchmark Suite
 * Compares compression performance against raw sharp
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { compressImage, compressImages, shutdownPool } = require('../src/index');

// Benchmark configuration
const RUNS = 5; // Number of runs for averaging
const TEST_IMAGE = path.join(__dirname, '..', 'IMG_2548.JPG');  // Use real photo
const OUTPUT_DIR = path.join(__dirname, 'output');

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function formatTime(ms) {
  if (ms < 1000) return ms.toFixed(2) + ' ms';
  return (ms / 1000).toFixed(2) + ' s';
}

async function measureTime(fn) {
  const start = process.hrtime.bigint();
  const result = await fn();
  const end = process.hrtime.bigint();
  const timeMs = Number(end - start) / 1_000_000;
  return { result, timeMs };
}

async function runBenchmark(name, fn, runs = RUNS) {
  const times = [];
  let lastResult;

  for (let i = 0; i < runs; i++) {
    const { result, timeMs } = await measureTime(fn);
    times.push(timeMs);
    lastResult = result;
  }

  const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);

  return {
    name,
    avgTime,
    minTime,
    maxTime,
    result: lastResult,
  };
}

async function getImageInfo(imagePath) {
  const stats = fs.statSync(imagePath);
  const metadata = await sharp(imagePath).metadata();
  return {
    size: stats.size,
    width: metadata.width,
    height: metadata.height,
    format: metadata.format,
  };
}

async function benchmarkCompression() {
  console.log(`\n${colors.bright}${colors.cyan}╔════════════════════════════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.bright}${colors.cyan}║              PICMIN BENCHMARK SUITE                        ║${colors.reset}`);
  console.log(`${colors.bright}${colors.cyan}╚════════════════════════════════════════════════════════════╝${colors.reset}\n`);

  // Check if test image exists
  if (!fs.existsSync(TEST_IMAGE)) {
    console.log(`${colors.yellow}Error: Test image not found at ${TEST_IMAGE}${colors.reset}`);
    console.log(`Please add a test image (e.g., IMG_2548.JPG) to the project root.`);
    process.exit(1);
  }

  const inputInfo = await getImageInfo(TEST_IMAGE);
  console.log(`${colors.bright}Input Image:${colors.reset}`);
  console.log(`  File: ${path.basename(TEST_IMAGE)}`);
  console.log(`  Size: ${formatBytes(inputInfo.size)}`);
  console.log(`  Dimensions: ${inputInfo.width}x${inputInfo.height}`);
  console.log(`  Format: ${inputInfo.format.toUpperCase()}`);
  console.log(`  Runs per test: ${RUNS}\n`);

  const results = [];

  // Benchmark 1: JPEG compression (picmin vs raw sharp)
  console.log(`${colors.bright}${colors.blue}▶ Benchmark 1: JPEG Compression${colors.reset}`);

  const jpegPicmin = await runBenchmark('picmin (JPEG)', async () => {
    return await compressImage(TEST_IMAGE, OUTPUT_DIR, {
      convertTo: 'jpeg',
      quality: 80,
    });
  });
  results.push(jpegPicmin);

  const jpegSharp = await runBenchmark('sharp (JPEG)', async () => {
    const outputPath = path.join(OUTPUT_DIR, 'sharp-output.jpg');
    await sharp(TEST_IMAGE).jpeg({ quality: 80, mozjpeg: true }).toFile(outputPath);
    return { outputPath };
  });
  results.push(jpegSharp);

  console.log(`  picmin: ${formatTime(jpegPicmin.avgTime)} (avg)`);
  console.log(`  sharp:  ${formatTime(jpegSharp.avgTime)} (avg)`);
  console.log();

  // Benchmark 2: WebP compression
  console.log(`${colors.bright}${colors.blue}▶ Benchmark 2: WebP Compression${colors.reset}`);

  const webpPicmin = await runBenchmark('picmin (WebP)', async () => {
    return await compressImage(TEST_IMAGE, OUTPUT_DIR, {
      convertTo: 'webp',
      quality: 80,
    });
  });
  results.push(webpPicmin);

  const webpSharp = await runBenchmark('sharp (WebP)', async () => {
    const outputPath = path.join(OUTPUT_DIR, 'sharp-output.webp');
    await sharp(TEST_IMAGE).webp({ quality: 80 }).toFile(outputPath);
    return { outputPath };
  });
  results.push(webpSharp);

  console.log(`  picmin: ${formatTime(webpPicmin.avgTime)} (avg)`);
  console.log(`  sharp:  ${formatTime(webpSharp.avgTime)} (avg)`);
  console.log();

  // Benchmark 3: AVIF compression (fewer runs since AVIF is slow)
  console.log(`${colors.bright}${colors.blue}▶ Benchmark 3: AVIF Compression${colors.reset}`);

  const avifPicmin = await runBenchmark('picmin (AVIF)', async () => {
    return await compressImage(TEST_IMAGE, OUTPUT_DIR, {
      convertTo: 'avif',
      quality: 80,
    });
  }, 3);  // Fewer runs for AVIF (slow encoder)
  results.push(avifPicmin);

  const avifSharp = await runBenchmark('sharp (AVIF)', async () => {
    const outputPath = path.join(OUTPUT_DIR, 'sharp-output.avif');
    await sharp(TEST_IMAGE).avif({ quality: 80 }).toFile(outputPath);
    return { outputPath };
  }, 3);  // Fewer runs for AVIF
  results.push(avifSharp);

  console.log(`  picmin: ${formatTime(avifPicmin.avgTime)} (avg)`);
  console.log(`  sharp:  ${formatTime(avifSharp.avgTime)} (avg)`);
  console.log();

  // Benchmark 4: Batch processing
  console.log(`${colors.bright}${colors.blue}▶ Benchmark 4: Batch Processing (10 images)${colors.reset}`);

  // Create temp images for batch test
  const batchDir = path.join(__dirname, 'batch-input');
  const batchOutput = path.join(__dirname, 'batch-output');
  
  if (!fs.existsSync(batchDir)) {
    fs.mkdirSync(batchDir, { recursive: true });
    for (let i = 0; i < 10; i++) {
      fs.copyFileSync(TEST_IMAGE, path.join(batchDir, `image-${i}.jpg`));
    }
  }
  if (!fs.existsSync(batchOutput)) {
    fs.mkdirSync(batchOutput, { recursive: true });
  }

  const batchSequential = await runBenchmark('batch (sequential)', async () => {
    return await compressImages(batchDir, batchOutput, {
      convertTo: 'webp',
      quality: 80,
      useWorkerPool: false,
    });
  }, 3);
  results.push(batchSequential);

  console.log(`  Sequential: ${formatTime(batchSequential.avgTime)} (avg)`);

  // Benchmark 5: Parallel batch processing with worker pool
  console.log(`${colors.bright}${colors.blue}▶ Benchmark 5: Parallel Batch Processing (10 images, worker pool)${colors.reset}`);

  const batchParallel = await runBenchmark('batch (parallel)', async () => {
    return await compressImages(batchDir, batchOutput, {
      convertTo: 'webp',
      quality: 80,
      useWorkerPool: true,
      workerPoolSize: 4,
    });
  }, 3);
  results.push(batchParallel);

  // Shutdown worker pool after parallel benchmark
  await shutdownPool();

  console.log(`  Parallel:   ${formatTime(batchParallel.avgTime)} (avg)`);
  
  const speedup = (batchSequential.avgTime / batchParallel.avgTime).toFixed(2);
  console.log(`  ${colors.green}Speedup: ${speedup}x faster with worker pool${colors.reset}`);
  console.log();

  // Summary
  console.log(`${colors.bright}${colors.cyan}╔════════════════════════════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.bright}${colors.cyan}║                    RESULTS SUMMARY                         ║${colors.reset}`);
  console.log(`${colors.bright}${colors.cyan}╚════════════════════════════════════════════════════════════╝${colors.reset}\n`);

  console.log(`${colors.bright}Compression Performance:${colors.reset}`);
  console.log(`┌─────────────────────┬────────────┬────────────┬────────────┐`);
  console.log(`│ Test                │ Avg Time   │ Min Time   │ Max Time   │`);
  console.log(`├─────────────────────┼────────────┼────────────┼────────────┤`);
  
  for (const r of results) {
    const name = r.name.padEnd(19);
    const avg = formatTime(r.avgTime).padStart(10);
    const min = formatTime(r.minTime).padStart(10);
    const max = formatTime(r.maxTime).padStart(10);
    console.log(`│ ${name} │ ${avg} │ ${min} │ ${max} │`);
  }
  
  console.log(`└─────────────────────┴────────────┴────────────┴────────────┘`);

  // Output file sizes
  console.log(`\n${colors.bright}Output File Sizes:${colors.reset}`);
  const outputs = fs.readdirSync(OUTPUT_DIR).filter(f => !f.startsWith('.'));
  for (const file of outputs) {
    const filePath = path.join(OUTPUT_DIR, file);
    const size = fs.statSync(filePath).size;
    const savings = ((1 - size / inputInfo.size) * 100).toFixed(1);
    console.log(`  ${file}: ${formatBytes(size)} (${savings}% smaller)`);
  }

  // Cleanup (don't delete the test image since it's a real file)
  console.log(`\n${colors.yellow}Cleaning up...${colors.reset}`);
  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  fs.rmSync(batchDir, { recursive: true, force: true });
  fs.rmSync(batchOutput, { recursive: true, force: true });

  console.log(`${colors.green}✓ Benchmark complete!${colors.reset}\n`);
}

// Run benchmarks
benchmarkCompression().catch(console.error);
