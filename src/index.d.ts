declare module 'picmin' {
  /**
   * Resize options for image transformation
   */
  export interface ResizeOptions {
    /** Width in pixels */
    width?: number;
    /** Height in pixels */
    height?: number;
    /** How the image should be resized to fit both provided dimensions */
    fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
    /** Position when using fit cover or contain */
    position?: string | number;
    /** Background color when using fit contain */
    background?: string;
    /** Do not enlarge if the width or height are already less than the specified dimensions */
    withoutEnlargement?: boolean;
  }

  /**
   * Crop options for extracting a region
   */
  export interface CropOptions {
    /** Zero-indexed offset from left edge */
    left: number;
    /** Zero-indexed offset from top edge */
    top: number;
    /** Width of region to extract */
    width: number;
    /** Height of region to extract */
    height: number;
  }

  /**
   * Quality preset names
   */
  export type QualityPreset = 'thumbnail' | 'web-optimized' | 'high-quality' | 'print-quality';

  /**
   * Compression type
   */
  export type CompressionType = 'lossy' | 'lossless';

  /**
   * Compression level
   */
  export type CompressionLevel = 'high' | 'medium' | 'low';

  /**
   * Supported output formats
   */
  export type OutputFormat = 'jpeg' | 'jpg' | 'png' | 'webp' | 'avif' | 'tiff' | 'gif' | 'svg';

  /**
   * Network speed presets for load time estimation
   */
  export type NetworkSpeedPreset = '2g' | '3g' | '4g' | '5g' | 'slow' | 'average' | 'fast' | 'fiber';

  /**
   * Options for image compression
   */
  export interface CompressionOptions {
    /** Output format for the compressed image */
    convertTo: OutputFormat;
    /** Quality level (1-100) for lossy compression */
    quality?: number;
    /** Compression level preset (high, medium, low) */
    compressionLevel?: CompressionLevel;
    /** Compression type (lossy or lossless) */
    compressionType?: CompressionType;
    /** Quality preset to use */
    preset?: QualityPreset;
    /** Resize options */
    resize?: ResizeOptions;
    /** Crop options */
    crop?: CropOptions;
    /** Generate HTML comparison preview */
    generatePreview?: boolean;
    /** Use mozjpeg for JPEG compression (better quality) */
    useMozjpeg?: boolean;
    /** Strip image metadata */
    stripMetadata?: boolean;
    /** Create progressive JPEG */
    progressive?: boolean;
    /** 
     * Network speed for load time estimation.
     * Can be a number (Mbps), a preset name ('3g', '4g', 'average', 'fast', 'fiber'), 
     * or false/'off' to disable load time calculation.
     * Default: 'average' (10 Mbps)
     */
    networkSpeed?: number | NetworkSpeedPreset | 'off' | 'none' | false;
    /** Input filename (for internal use) */
    inputFileName?: string;
  }

  /**
   * Options for batch compression
   */
  export interface BatchCompressionOptions extends CompressionOptions {
    /** Number of concurrent compression operations (default: 5) */
    concurrency?: number;
    /** Use worker pool for true parallel processing */
    useWorkerPool?: boolean;
    /** Number of worker threads when using worker pool (default: CPU cores - 1) */
    workerPoolSize?: number;
  }

  /**
   * Statistics returned after compression
   */
  export interface CompressionStats {
    /** Original file size in bytes */
    inputSize: number;
    /** Compressed file size in bytes */
    outputSize: number;
    /** Percentage of size reduction */
    savings: string;
    /** Estimated load time for original image (seconds), null if disabled */
    originalLoadTime: string | null;
    /** Estimated load time for compressed image (seconds), null if disabled */
    compressedLoadTime: string | null;
    /** Load time improvement in seconds, null if disabled */
    loadTimeImprovement: string | null;
    /** Network speed used for calculation (Mbps), null if disabled */
    networkSpeed: number | null;
    /** Name of the input file */
    inputFileName: string;
  }

  /**
   * Result of compression (can be stats or error)
   */
  export type CompressionResult = CompressionStats | { error: string; inputFileName: string };

  /**
   * Quality preset configuration
   */
  export interface QualityPresetConfig {
    quality: number;
    resize: ResizeOptions | null;
    description: string;
  }

  /**
   * Available quality presets
   */
  export const QUALITY_PRESETS: {
    [key in QualityPreset]: QualityPresetConfig;
  };

  /**
   * Supported image file extensions
   */
  export const SUPPORTED_EXTENSIONS: string[];

  /**
   * Compression level to quality mapping
   */
  export const COMPRESSION_LEVELS: {
    high: 90;
    medium: 70;
    low: 50;
  };

  /**
   * Compress a single image
   * 
   * @param inputPath - Path to the input image file
   * @param outputPath - Directory path where the compressed image will be saved
   * @param options - Compression options
   * @returns Promise resolving to compression statistics
   * 
   * @example
   * ```typescript
   * import { compressImage } from 'picmin';
   * 
   * const stats = await compressImage('input.jpg', 'output/', {
   *   convertTo: 'webp',
   *   quality: 80,
   *   resize: { width: 1920, height: 1080, fit: 'inside' }
   * });
   * 
   * console.log(`Saved ${stats.savings}% of file size`);
   * ```
   */
  export function compressImage(
    inputPath: string,
    outputPath: string,
    options: CompressionOptions
  ): Promise<CompressionStats>;

  /**
   * Compress multiple images in batch
   * 
   * @param inputPaths - Array of file paths, directory path, or glob pattern
   * @param outputPath - Directory path where compressed images will be saved
   * @param options - Batch compression options
   * @returns Promise resolving to array of compression results
   * 
   * @example
   * ```typescript
   * import { compressImages } from 'picmin';
   * 
   * // Using glob pattern
   * const results = await compressImages('src/images/**\/*.{jpg,png}', 'dist/images/', {
   *   convertTo: 'webp',
   *   preset: 'web-optimized',
   *   concurrency: 10
   * });
   * 
   * console.log(`Compressed ${results.length} images`);
   * ```
   */
  export function compressImages(
    inputPaths: string | string[],
    outputPath: string,
    options: BatchCompressionOptions
  ): Promise<CompressionResult[]>;

  // ============ Configuration ============

  /**
   * Configuration file options
   */
  export interface Config extends Partial<CompressionOptions> {
    /** Watch mode settings */
    watch?: WatchOptions;
    /** Plugins to load */
    plugins?: Array<string | [string, object] | Plugin>;
  }

  /**
   * Watch mode options
   */
  export interface WatchOptions {
    /** Glob patterns to ignore */
    ignored?: string[];
    /** Keep watching after initial scan */
    persistent?: boolean;
    /** Don't process existing files on start */
    ignoreInitial?: boolean;
    /** Debounce delay in milliseconds */
    debounceDelay?: number;
  }

  /**
   * Load configuration from file
   */
  export function loadConfig(cliOptions?: object, configPath?: string): Config;

  /**
   * Generate sample config file content
   */
  export function generateSampleConfig(format?: 'json' | 'js'): string;

  /**
   * Default configuration values
   */
  export const DEFAULT_CONFIG: Config;

  /**
   * Supported config file names
   */
  export const CONFIG_FILES: string[];

  // ============ Watch Mode ============

  /**
   * Watcher control object
   */
  export interface Watcher {
    /** Stop watching */
    close(): void;
    /** Number of watched directories */
    readonly watchedCount: number;
    /** Whether still actively watching */
    readonly isWatching: boolean;
  }

  /**
   * Watch callbacks
   */
  export interface WatchCallbacks {
    onReady?: (directory: string) => void;
    onAdd?: (filePath: string) => void;
    onChange?: (filePath: string) => void;
    onError?: (filePath: string, error: Error) => void;
    onProcessed?: (filePath: string, result: CompressionStats | { error: string }) => void;
  }

  /**
   * Watch a directory for image changes
   */
  export function watchDirectory(
    inputDir: string,
    outputDir: string,
    options?: CompressionOptions & { watch?: WatchOptions },
    callbacks?: WatchCallbacks
  ): Watcher;

  /**
   * Watch with glob pattern
   */
  export function watchGlob(
    pattern: string,
    outputDir: string,
    options?: CompressionOptions & { watch?: WatchOptions },
    callbacks?: WatchCallbacks
  ): Promise<Watcher>;

  // ============ Dry Run ============

  /**
   * Dry run analysis result for a single file
   */
  export interface FileAnalysis {
    inputPath: string;
    outputPath: string;
    inputSize: number;
    inputSizeFormatted: string;
    estimatedOutputSize: number;
    estimatedOutputSizeFormatted: string;
    estimatedSavings: string;
    inputFormat: string;
    outputFormat: string;
    inputDimensions: string;
    outputDimensions: string;
    willResize: boolean;
    willCrop: boolean;
    compressionType: string;
    quality: number;
    loadTimeInfo: {
      networkSpeed: number;
      originalLoadTime: string;
      estimatedLoadTime: string;
    } | null;
    isEstimate: boolean;
    error?: string;
  }

  /**
   * Dry run analysis summary
   */
  export interface AnalysisSummary {
    totalFiles: number;
    analyzedFiles: number;
    errorFiles: number;
    totalInputSize: number;
    totalInputSizeFormatted: string;
    totalEstimatedOutputSize: number;
    totalEstimatedOutputSizeFormatted: string;
    totalEstimatedSavings: string;
    isEstimate: boolean;
  }

  /**
   * Full dry run analysis result
   */
  export interface DryRunAnalysis {
    files: FileAnalysis[];
    summary: AnalysisSummary;
  }

  /**
   * Analyze a single file without compressing
   */
  export function analyzeFile(
    inputPath: string,
    outputPath: string,
    options?: CompressionOptions
  ): Promise<FileAnalysis>;

  /**
   * Analyze multiple files without compressing
   */
  export function analyzeFiles(
    inputPaths: string | string[],
    outputPath: string,
    options?: CompressionOptions
  ): Promise<DryRunAnalysis>;

  /**
   * Format dry run results for console output
   */
  export function formatDryRunOutput(analysis: DryRunAnalysis, verbose?: boolean): string;

  // ============ Plugins ============

  /**
   * Plugin hook names
   */
  export const HOOKS: {
    BEFORE_COMPRESS: 'beforeCompress';
    AFTER_COMPRESS: 'afterCompress';
    BEFORE_BATCH: 'beforeBatch';
    AFTER_BATCH: 'afterBatch';
    TRANSFORM: 'transform';
    VALIDATE: 'validate';
  };

  /**
   * Plugin interface
   */
  export interface Plugin {
    name?: string;
    beforeCompress?: (context: object, options: object) => object | void | Promise<object | void>;
    afterCompress?: (context: object, options: object) => object | void | Promise<object | void>;
    beforeBatch?: (context: object, options: object) => object | void | Promise<object | void>;
    afterBatch?: (context: object, options: object) => object | void | Promise<object | void>;
    transform?: (context: object, options: object) => object | void | Promise<object | void>;
    validate?: (context: object, options: object) => object | void | Promise<object | void>;
    apply?: (manager: PluginManager, options: object) => void;
  }

  /**
   * Plugin manager class
   */
  export class PluginManager {
    load(plugin: string | Plugin | Function | [string, object], options?: object): object;
    loadAll(plugins: Array<string | Plugin | [string, object]>): void;
    runHook(hookName: string, context: object): Promise<object>;
    getPlugin(name: string): object | undefined;
    unload(name: string): void;
    readonly hasPlugins: boolean;
    readonly pluginNames: string[];
    clear(): void;
  }

  /**
   * Global plugin manager instance
   */
  export const pluginManager: PluginManager;

  /**
   * Create a plugin helper
   */
  export function createPlugin(name: string, hooks: Partial<Plugin>): Plugin;

  // ============ Worker Pool ============

  /**
   * Default number of worker threads
   */
  export const DEFAULT_POOL_SIZE: number;

  /**
   * Worker pool for parallel processing
   */
  export class WorkerPool {
    constructor(size?: number);
    initialize(): void;
    submit(taskData: object): Promise<any>;
    map<T, R>(items: T[], taskCreator: (item: T) => object): Promise<R[]>;
    shutdown(force?: boolean): Promise<void>;
    readonly stats: { size: number; active: number; queued: number; total: number };
  }

  /**
   * Get or create global worker pool
   */
  export function getPool(size?: number): WorkerPool;

  /**
   * Shutdown global worker pool
   */
  export function shutdownPool(): Promise<void>;

  // ============ Network Presets ============

  /**
   * Available network speed presets
   */
  export const NETWORK_PRESETS: {
    '2g': number;
    '3g': number;
    '4g': number;
    '5g': number;
    'slow': number;
    'average': number;
    'fast': number;
    'fiber': number;
  };
}
