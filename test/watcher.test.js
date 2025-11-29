const { expect } = require('chai');
const fs = require('fs');
const path = require('path');
const { watchDirectory, isImageFile, shouldIgnore } = require('../src/lib/watcher');

describe('Watcher Module', function () {
  this.timeout(10000);

  const testDir = path.resolve(__dirname, 'watch-test-dir');
  const outputDir = path.resolve(__dirname, 'watch-output');

  before(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
    fs.rmSync(outputDir, { recursive: true, force: true });
  });

  describe('isImageFile()', () => {
    it('should return true for supported image extensions', () => {
      const supportedFiles = [
        'image.jpg', 'image.jpeg', 'image.png', 'image.webp',
        'image.avif', 'image.gif', 'image.svg', 'image.tiff', 'image.tif'
      ];
      
      supportedFiles.forEach(file => {
        expect(isImageFile(file), `${file} should be recognized`).to.be.true;
      });
    });

    it('should return false for non-image extensions', () => {
      const unsupportedFiles = [
        'document.pdf', 'script.js', 'style.css', 'data.json', 'readme.md'
      ];
      
      unsupportedFiles.forEach(file => {
        expect(isImageFile(file), `${file} should not be recognized`).to.be.false;
      });
    });

    it('should handle uppercase extensions', () => {
      expect(isImageFile('IMAGE.JPG')).to.be.true;
      expect(isImageFile('IMAGE.PNG')).to.be.true;
    });
  });

  describe('shouldIgnore()', () => {
    it('should ignore node_modules paths', () => {
      const patterns = ['**/node_modules/**'];
      
      // The pattern matching uses regex - needs full path matching
      expect(shouldIgnore('project/node_modules/sharp/image.jpg', patterns)).to.be.true;
      expect(shouldIgnore('/project/node_modules/dep/file.png', patterns)).to.be.true;
    });

    it('should ignore .git paths', () => {
      const patterns = ['**/.git/**'];
      
      expect(shouldIgnore('/project/.git/objects/image.png', patterns)).to.be.true;
      expect(shouldIgnore('repo/.git/hooks/test.png', patterns)).to.be.true;
    });

    it('should not ignore valid paths', () => {
      const patterns = ['**/node_modules/**', '**/.git/**'];
      
      expect(shouldIgnore('/project/src/images/photo.jpg', patterns)).to.be.false;
      expect(shouldIgnore('assets/logo.png', patterns)).to.be.false;
    });

    it('should handle empty patterns array', () => {
      expect(shouldIgnore('/any/path/file.jpg', [])).to.be.false;
    });
  });

  describe('watchDirectory()', () => {
    it('should start and stop a watcher', (done) => {
      // Use setTimeout to defer assertions to after watcher is assigned
      const callbacks = {
        onReady: () => {
          setTimeout(() => {
            try {
              expect(watcher).to.have.property('close').that.is.a('function');
              expect(watcher).to.have.property('isWatching');
              watcher.close();
              done();
            } catch (err) {
              done(err);
            }
          }, 10);
        },
        onError: (dir, err) => {
          setTimeout(() => {
            if (watcher) watcher.close();
            done(err);
          }, 10);
        }
      };
      
      const watcher = watchDirectory(testDir, outputDir, {
        convertTo: 'webp',
        watch: {
          debounceDelay: 100
        }
      }, callbacks);
    });

    it('should report watching status', (done) => {
      const callbacks = {
        onReady: () => {
          setTimeout(() => {
            try {
              expect(watcher.isWatching).to.be.true;
              expect(watcher.watchedCount).to.be.at.least(1);
              
              watcher.close();
              
              expect(watcher.isWatching).to.be.false;
              done();
            } catch (err) {
              done(err);
            }
          }, 10);
        },
        onError: (dir, err) => {
          setTimeout(() => {
            if (watcher) watcher.close();
            done(err);
          }, 10);
        }
      };
      
      const watcher = watchDirectory(testDir, outputDir, {
        convertTo: 'jpeg'
      }, callbacks);
    });
  });
});
