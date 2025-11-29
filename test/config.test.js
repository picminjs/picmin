const { expect } = require('chai');
const fs = require('fs');
const path = require('path');
const { 
  loadConfig, 
  findConfigFile, 
  generateSampleConfig,
  DEFAULT_CONFIG 
} = require('../src/lib/config');

describe('Config Module', function () {
  this.timeout(10000);

  const testDir = path.resolve(__dirname, 'config-test-dir');

  before(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  describe('DEFAULT_CONFIG', () => {
    it('should export default configuration', () => {
      expect(DEFAULT_CONFIG).to.be.an('object');
      expect(DEFAULT_CONFIG).to.have.property('convertTo').that.equals('jpeg');
      expect(DEFAULT_CONFIG).to.have.property('compressionType').that.equals('lossy');
      expect(DEFAULT_CONFIG).to.have.property('quality').that.equals(80);
      expect(DEFAULT_CONFIG).to.have.property('useMozjpeg').that.is.true;
      expect(DEFAULT_CONFIG).to.have.property('stripMetadata').that.is.true;
      expect(DEFAULT_CONFIG).to.have.property('progressive').that.is.true;
      expect(DEFAULT_CONFIG).to.have.property('concurrency').that.equals(5);
    });

    it('should have watch configuration defaults', () => {
      expect(DEFAULT_CONFIG.watch).to.be.an('object');
      expect(DEFAULT_CONFIG.watch).to.have.property('ignored').that.is.an('array');
      expect(DEFAULT_CONFIG.watch.ignored).to.include('**/node_modules/**');
      expect(DEFAULT_CONFIG.watch.ignored).to.include('**/.git/**');
    });
  });

  describe('findConfigFile()', () => {
    it('should return null if no config file exists', () => {
      const emptyDir = path.join(testDir, 'empty');
      fs.mkdirSync(emptyDir, { recursive: true });
      
      const result = findConfigFile(emptyDir);
      
      expect(result).to.be.null;
    });

    it('should find .picminrc file', () => {
      const configDir = path.join(testDir, 'with-rc');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(path.join(configDir, '.picminrc'), '{"quality": 90}');
      
      const result = findConfigFile(configDir);
      
      expect(result).to.equal(path.join(configDir, '.picminrc'));
    });

    it('should find .picminrc.json file', () => {
      const configDir = path.join(testDir, 'with-json');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(path.join(configDir, '.picminrc.json'), '{"quality": 85}');
      
      const result = findConfigFile(configDir);
      
      expect(result).to.equal(path.join(configDir, '.picminrc.json'));
    });

    it('should find picmin.config.js file', () => {
      const configDir = path.join(testDir, 'with-js');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(path.join(configDir, 'picmin.config.js'), 'module.exports = { quality: 75 };');
      
      const result = findConfigFile(configDir);
      
      expect(result).to.equal(path.join(configDir, 'picmin.config.js'));
    });

    it('should search parent directories', () => {
      const parentDir = path.join(testDir, 'parent-search');
      const childDir = path.join(parentDir, 'child', 'grandchild');
      fs.mkdirSync(childDir, { recursive: true });
      fs.writeFileSync(path.join(parentDir, '.picminrc'), '{"quality": 70}');
      
      const result = findConfigFile(childDir);
      
      expect(result).to.equal(path.join(parentDir, '.picminrc'));
    });
  });

  describe('loadConfig()', () => {
    it('should return default config if no file exists', () => {
      const config = loadConfig({}, '/non/existent/path/.picminrc');
      
      expect(config).to.have.property('quality').that.equals(DEFAULT_CONFIG.quality);
      expect(config).to.have.property('convertTo').that.equals(DEFAULT_CONFIG.convertTo);
    });

    it('should load and merge JSON config file', () => {
      const configDir = path.join(testDir, 'merge-test');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(
        path.join(configDir, '.picminrc'), 
        JSON.stringify({ quality: 95, convertTo: 'webp' })
      );
      
      const config = loadConfig({}, path.join(configDir, '.picminrc'));
      
      expect(config.quality).to.equal(95);
      expect(config.convertTo).to.equal('webp');
      // Default values should still be present
      expect(config.useMozjpeg).to.be.true;
    });

    it('should load JavaScript config file', () => {
      const configDir = path.join(testDir, 'js-config');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(
        path.join(configDir, 'picmin.config.js'),
        'module.exports = { quality: 65, preset: "web-optimized" };'
      );
      
      const config = loadConfig({}, path.join(configDir, 'picmin.config.js'));
      
      expect(config.quality).to.equal(65);
      expect(config.preset).to.equal('web-optimized');
    });

    it('should prioritize CLI options over file config', () => {
      const configDir = path.join(testDir, 'cli-priority');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(
        path.join(configDir, '.picminrc'),
        JSON.stringify({ quality: 80, convertTo: 'jpeg' })
      );
      
      const cliOptions = { quality: 50, compressionType: 'lossless' };
      const config = loadConfig(cliOptions, path.join(configDir, '.picminrc'));
      
      // CLI should override file
      expect(config.quality).to.equal(50);
      expect(config.compressionType).to.equal('lossless');
      // File config should still apply for non-overridden values
      expect(config.convertTo).to.equal('jpeg');
    });

    it('should merge nested watch options', () => {
      const configDir = path.join(testDir, 'nested-merge');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(
        path.join(configDir, '.picminrc'),
        JSON.stringify({ 
          watch: { 
            ignored: ['**/dist/**'], 
            persistent: false 
          } 
        })
      );
      
      const config = loadConfig({}, path.join(configDir, '.picminrc'));
      
      expect(config.watch.ignored).to.deep.equal(['**/dist/**']);
      expect(config.watch.persistent).to.be.false;
    });

    it('should ignore undefined CLI options', () => {
      const cliOptions = { 
        quality: undefined, 
        convertTo: 'avif',
        preset: undefined 
      };
      
      const config = loadConfig(cliOptions);
      
      // Undefined values should not override defaults
      expect(config.quality).to.equal(DEFAULT_CONFIG.quality);
      expect(config.convertTo).to.equal('avif');
      expect(config.preset).to.be.null;
    });
  });

  describe('generateSampleConfig()', () => {
    it('should generate JSON config', () => {
      const config = generateSampleConfig('json');
      
      expect(config).to.be.a('string');
      expect(() => JSON.parse(config)).to.not.throw();
      
      const parsed = JSON.parse(config);
      expect(parsed).to.have.property('quality');
      expect(parsed).to.have.property('convertTo');
    });

    it('should generate JavaScript config', () => {
      const config = generateSampleConfig('js');
      
      expect(config).to.be.a('string');
      expect(config).to.include('module.exports');
      expect(config).to.include('quality');
    });

    it('should default to JSON format', () => {
      const config = generateSampleConfig();
      
      expect(() => JSON.parse(config)).to.not.throw();
    });
  });
});
