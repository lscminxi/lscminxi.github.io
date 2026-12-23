'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DEFAULT_COLOR } = require('../colors.cjs');

test('desktop effect retains outer rings and bloom without disabling click or drag', () => {
  const callbacks = {}, calls = [], params = new Map(); let options, ready = false;
  class BAClickFX {
    constructor(config) { options = config; }
    setFxParam(name, value) { params.set(name, value); }
    pointerDown(point) { calls.push(['down', point]); }
    pointerMove(point) { calls.push(['move', point]); }
    pointerUp(id) { calls.push(['up', id]); }
    pointerCancel(id) { calls.push(['cancel', id]); }
    updateConfig(config) { calls.push(['config', config]); }
    setThemeColor(value) { calls.push(['color', value]); }
    setThemeColorMode(value) { calls.push(['mode', value]); }
    setPaused(value) { calls.push(['paused', value]); }
  }
  const clickOverlay = { ready() { ready = true; }, onPointer(fn) { callbacks.pointer = fn; }, onColor(fn) { callbacks.color = fn; }, onColorMode(fn) { callbacks.mode = fn; }, onPause(fn) { callbacks.pause = fn; } };
  const source = fs.readFileSync(path.join(__dirname, '../src/overlay.js'), 'utf8').replace(/^import .*?;\s*/, '');
  vm.runInNewContext(source, { BAClickFX, window: { clickOverlay } });
  assert(ready); assert.equal(options.themeColor, DEFAULT_COLOR);
  assert.equal(options.themeColorMode, 'relative-oklch');
  assert.equal(options.hostCompositing, 'source-over');
  assert.equal(options.hostCompositingSurface, 'transparent-window');
  assert.equal(params.has('rings.count'), false);
  assert.equal(params.has('bloom.intensity'), false);
  assert.equal(params.get('bloom.resolutionScale'), 0.3);
  assert.equal(params.has('shards.clickCount'), false);
  assert.equal(params.has('disk.radius'), false);
  callbacks.pointer({ type: 'down', x: 2, y: 3 });
  callbacks.pointer({ type: 'move', x: 4, y: 5 });
  callbacks.pointer({ type: 'up', x: 4, y: 5 });
  assert.deepEqual(calls.map(call => call[0]), ['cancel', 'down', 'move', 'up']);
  callbacks.color('#abcdef'); callbacks.mode('hue-only');
  assert.deepEqual(calls.slice(-2).map(call => call[0]), ['color', 'mode']);
});

test('upstream ba-click-fx retains its default bloom and rings', async () => {
  const { pathToFileURL } = require('node:url');
  const lib = await import(pathToFileURL(path.join(__dirname, '../ui/vendor/ba-click-fx.js')).href);
  const result = lib.applyFxParamPatch({ 'bloom.resolutionScale': 0.3 }, { strict: true });
  assert.equal(result.committed, true);
  assert.deepEqual(result.rejected, []);
  assert(result.applied.some(item => item.path === 'bloom.resolutionScale' && item.value === 0.3));
  assert(lib.UNITY_FX_TOUCH.bloom.intensity > 0);
  assert(lib.UNITY_FX_TOUCH.rings.count > 0);
  assert.equal(lib.DEFAULT_THEME_COLOR, DEFAULT_COLOR);
  assert.equal(lib.DEFAULT_THEME_COLOR_MODE, 'relative-oklch');
  const website = fs.readFileSync(path.join(__dirname, '../../blog/themes/minxi/source/js/pointer-effects.js'), 'utf8');
  assert(!/themeColor\s*:/.test(website), 'website must use the library default theme');
});
