const { expect } = require('chai');
const path = require('path');
const { 
  PluginManager, 
  pluginManager, 
  createPlugin, 
  HOOKS 
} = require('../src/lib/plugins');

describe('Plugins Module', function () {
  this.timeout(10000);

  describe('HOOKS', () => {
    it('should export all hook types', () => {
      expect(HOOKS).to.be.an('object');
      expect(HOOKS).to.have.property('BEFORE_COMPRESS');
      expect(HOOKS).to.have.property('AFTER_COMPRESS');
      expect(HOOKS).to.have.property('BEFORE_BATCH');
      expect(HOOKS).to.have.property('AFTER_BATCH');
      expect(HOOKS).to.have.property('TRANSFORM');
      expect(HOOKS).to.have.property('VALIDATE');
    });
  });

  describe('PluginManager', () => {
    let manager;

    beforeEach(() => {
      manager = new PluginManager();
    });

    it('should create a new plugin manager instance', () => {
      expect(manager).to.be.instanceOf(PluginManager);
      expect(manager.plugins).to.be.instanceOf(Map);
      expect(manager.hooks).to.be.an('object');
    });

    it('should have empty hooks by default', () => {
      Object.values(HOOKS).forEach(hookName => {
        expect(manager.hooks[hookName]).to.be.an('array').that.is.empty;
      });
    });

    describe('load()', () => {
      it('should load a plugin object with hooks', () => {
        const plugin = {
          name: 'test-plugin',
          [HOOKS.BEFORE_COMPRESS]: (ctx) => ctx
        };

        const instance = manager.load(plugin);

        expect(instance).to.have.property('name').that.equals('test-plugin');
        expect(manager.plugins.has('test-plugin')).to.be.true;
        expect(manager.hooks[HOOKS.BEFORE_COMPRESS]).to.have.lengthOf(1);
      });

      it('should load a factory function plugin', () => {
        const pluginFactory = (options) => ({
          [HOOKS.AFTER_COMPRESS]: (ctx) => ({ ...ctx, custom: options.value })
        });

        const instance = manager.load(pluginFactory, { value: 'test' });

        expect(instance).to.have.property('options');
        expect(instance.options.value).to.equal('test');
        // The hook gets registered in manager.hooks, not instance.hooks for factory plugins
        expect(manager.hooks[HOOKS.AFTER_COMPRESS]).to.have.lengthOf(1);
      });

      it('should load a plugin with array format [plugin, options]', () => {
        const plugin = {
          name: 'array-plugin',
          [HOOKS.VALIDATE]: () => true
        };

        const instance = manager.load([plugin, { enabled: true }]);

        expect(instance.options.enabled).to.be.true;
      });

      it('should throw on invalid plugin format', () => {
        expect(() => manager.load(123)).to.throw();
        expect(() => manager.load(true)).to.throw();
      });
    });

    describe('loadAll()', () => {
      it('should load multiple plugins at once', () => {
        const plugins = [
          { name: 'plugin1', [HOOKS.BEFORE_COMPRESS]: () => {} },
          { name: 'plugin2', [HOOKS.AFTER_COMPRESS]: () => {} }
        ];

        manager.loadAll(plugins);

        expect(manager.plugins.size).to.equal(2);
        expect(manager.plugins.has('plugin1')).to.be.true;
        expect(manager.plugins.has('plugin2')).to.be.true;
      });
    });

    describe('runHook()', () => {
      it('should run all handlers for a hook', async () => {
        let callCount = 0;

        manager.load({
          name: 'counter1',
          [HOOKS.BEFORE_COMPRESS]: () => { callCount++; }
        });

        manager.load({
          name: 'counter2',
          [HOOKS.BEFORE_COMPRESS]: () => { callCount++; }
        });

        await manager.runHook(HOOKS.BEFORE_COMPRESS, {});

        expect(callCount).to.equal(2);
      });

      it('should pass context through hook chain', async () => {
        manager.load({
          name: 'modifier',
          [HOOKS.TRANSFORM]: (ctx) => ({ ...ctx, modified: true })
        });

        const result = await manager.runHook(HOOKS.TRANSFORM, { original: true });

        expect(result).to.have.property('original').that.is.true;
        expect(result).to.have.property('modified').that.is.true;
      });

      it('should handle async hooks', async () => {
        manager.load({
          name: 'async-plugin',
          [HOOKS.BEFORE_COMPRESS]: async (ctx) => {
            await new Promise(resolve => setTimeout(resolve, 10));
            return { ...ctx, async: true };
          }
        });

        const result = await manager.runHook(HOOKS.BEFORE_COMPRESS, {});

        expect(result).to.have.property('async').that.is.true;
      });

      it('should return original context if no hooks registered', async () => {
        const ctx = { data: 'test' };
        const result = await manager.runHook(HOOKS.VALIDATE, ctx);

        expect(result).to.deep.equal(ctx);
      });
    });

    describe('getPlugin()', () => {
      it('should retrieve a loaded plugin by name', () => {
        manager.load({ name: 'retrievable', [HOOKS.VALIDATE]: () => {} });

        const plugin = manager.getPlugin('retrievable');

        expect(plugin).to.have.property('name').that.equals('retrievable');
      });

      it('should return undefined for non-existent plugin', () => {
        const plugin = manager.getPlugin('non-existent');

        expect(plugin).to.be.undefined;
      });
    });

    describe('unload()', () => {
      it('should remove a plugin and its hooks', () => {
        manager.load({ name: 'removable', [HOOKS.BEFORE_COMPRESS]: () => {} });

        expect(manager.plugins.has('removable')).to.be.true;
        expect(manager.hooks[HOOKS.BEFORE_COMPRESS]).to.have.lengthOf(1);

        manager.unload('removable');

        expect(manager.plugins.has('removable')).to.be.false;
        expect(manager.hooks[HOOKS.BEFORE_COMPRESS]).to.have.lengthOf(0);
      });
    });
  });

  describe('createPlugin()', () => {
    it('should create a plugin with specified hooks', () => {
      const plugin = createPlugin('my-plugin', {
        [HOOKS.BEFORE_COMPRESS]: (ctx) => ctx,
        [HOOKS.AFTER_COMPRESS]: (ctx) => ctx
      });

      expect(plugin).to.have.property('name').that.equals('my-plugin');
      expect(plugin).to.have.property(HOOKS.BEFORE_COMPRESS).that.is.a('function');
      expect(plugin).to.have.property(HOOKS.AFTER_COMPRESS).that.is.a('function');
    });
  });

  describe('pluginManager (singleton)', () => {
    it('should export a global plugin manager instance', () => {
      expect(pluginManager).to.be.instanceOf(PluginManager);
    });
  });
});
