/**
 * Plugin system for extensibility
 * Allows custom processing steps before and after compression
 */

const path = require('path');
const fs = require('fs');

/**
 * Plugin hook types
 */
const HOOKS = {
  BEFORE_COMPRESS: 'beforeCompress',
  AFTER_COMPRESS: 'afterCompress',
  BEFORE_BATCH: 'beforeBatch',
  AFTER_BATCH: 'afterBatch',
  TRANSFORM: 'transform',
  VALIDATE: 'validate'
};

/**
 * Plugin manager
 */
class PluginManager {
  constructor() {
    this.plugins = new Map();
    this.hooks = {
      [HOOKS.BEFORE_COMPRESS]: [],
      [HOOKS.AFTER_COMPRESS]: [],
      [HOOKS.BEFORE_BATCH]: [],
      [HOOKS.AFTER_BATCH]: [],
      [HOOKS.TRANSFORM]: [],
      [HOOKS.VALIDATE]: []
    };
  }
  
  /**
   * Load a plugin
   * @param {string|Array|Object} plugin - Plugin definition
   * @param {Object} options - Plugin options
   */
  load(plugin, options = {}) {
    let pluginModule;
    let pluginOptions = options;
    let pluginName;
    
    // Handle different plugin formats
    if (Array.isArray(plugin)) {
      [plugin, pluginOptions = {}] = plugin;
    }
    
    if (typeof plugin === 'string') {
      pluginName = plugin;
      
      // Try to load as module
      try {
        if (plugin.startsWith('.') || plugin.startsWith('/')) {
          // Local plugin
          const pluginPath = path.resolve(plugin);
          pluginModule = require(pluginPath);
        } else {
          // npm package
          pluginModule = require(plugin);
        }
      } catch (error) {
        throw new Error(`Failed to load plugin "${plugin}": ${error.message}`);
      }
    } else if (typeof plugin === 'object') {
      pluginModule = plugin;
      pluginName = plugin.name || 'anonymous';
    } else if (typeof plugin === 'function') {
      // Factory function - call it directly
      pluginModule = plugin;
      pluginName = plugin.name || 'anonymous';
    } else {
      throw new Error('Invalid plugin format');
    }
    
    // Initialize plugin
    const instance = this._initializePlugin(pluginModule, pluginOptions);
    instance.name = pluginName;
    
    this.plugins.set(pluginName, instance);
    
    return instance;
  }
  
  /**
   * Initialize a plugin
   * @private
   */
  _initializePlugin(pluginModule, options) {
    const instance = {
      options,
      hooks: {}
    };
    
    // Handle default export
    const plugin = pluginModule.default || pluginModule;
    
    // Factory function pattern
    if (typeof plugin === 'function') {
      const result = plugin(options);
      if (result && typeof result === 'object') {
        Object.assign(instance.hooks, result);
      }
    }
    // Object with hooks
    else if (typeof plugin === 'object') {
      // Plugin with apply method
      if (typeof plugin.apply === 'function') {
        plugin.apply(this, options);
      }
      
      // Direct hook definitions
      for (const hook of Object.values(HOOKS)) {
        if (typeof plugin[hook] === 'function') {
          instance.hooks[hook] = plugin[hook];
        }
      }
    }
    
    // Register hooks
    for (const [hookName, hookFn] of Object.entries(instance.hooks)) {
      if (this.hooks[hookName]) {
        this.hooks[hookName].push({
          plugin: instance,
          handler: hookFn
        });
      }
    }
    
    return instance;
  }
  
  /**
   * Load multiple plugins
   * @param {Array} plugins - Plugin definitions
   */
  loadAll(plugins) {
    for (const plugin of plugins) {
      if (Array.isArray(plugin)) {
        this.load(plugin[0], plugin[1]);
      } else {
        this.load(plugin);
      }
    }
  }
  
  /**
   * Run hooks for a specific event
   * @param {string} hookName - Hook name
   * @param {Object} context - Context to pass to hooks
   * @returns {Promise<Object>} Modified context
   */
  async runHook(hookName, context) {
    const hooks = this.hooks[hookName] || [];
    let result = context;
    
    for (const { plugin, handler } of hooks) {
      try {
        const hookResult = await handler(result, plugin.options);
        if (hookResult !== undefined) {
          result = hookResult;
        }
      } catch (error) {
        console.error(`Plugin "${plugin.name}" error in ${hookName}:`, error.message);
        // Continue with other plugins unless it's a validation hook
        if (hookName === HOOKS.VALIDATE) {
          throw error;
        }
      }
    }
    
    return result;
  }
  
  /**
   * Check if any plugins are loaded
   */
  get hasPlugins() {
    return this.plugins.size > 0;
  }
  
  /**
   * Get loaded plugin names
   */
  get pluginNames() {
    return Array.from(this.plugins.keys());
  }
  
  /**
   * Get a plugin by name
   * @param {string} name - Plugin name
   * @returns {Object|undefined} Plugin instance or undefined
   */
  getPlugin(name) {
    return this.plugins.get(name);
  }
  
  /**
   * Unload a plugin by name
   * @param {string} name - Plugin name
   */
  unload(name) {
    const instance = this.plugins.get(name);
    if (!instance) return;
    
    // Remove hooks registered by this plugin
    for (const hookName of Object.keys(this.hooks)) {
      this.hooks[hookName] = this.hooks[hookName].filter(h => h.plugin !== instance);
    }
    
    this.plugins.delete(name);
  }
  
  /**
   * Clear all plugins
   */
  clear() {
    this.plugins.clear();
    for (const hook of Object.keys(this.hooks)) {
      this.hooks[hook] = [];
    }
  }
}

/**
 * Create a plugin
 * @param {string} name - Plugin name
 * @param {Object} hooks - Hook implementations
 * @returns {Object} Plugin object
 */
function createPlugin(name, hooks) {
  return {
    name,
    ...hooks
  };
}

// Singleton instance
const pluginManager = new PluginManager();

module.exports = {
  PluginManager,
  pluginManager,
  createPlugin,
  HOOKS
};
