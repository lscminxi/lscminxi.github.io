import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';

async function setup({ stored = null, reduced = false } = {}) {
  const dom = new JSDOM('<input id="pointer-effects-enabled" type="checkbox">', { url: 'https://example.test', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (stored) w.localStorage.setItem('minxi.pointer-effects', stored);
  w.matchMedia = () => ({ matches: reduced });
  w.eval(await readFile('themes/minxi/source/js/pointer-effects.js', 'utf8'));
  return { dom, w, toggle: w.document.querySelector('input') };
}

test('preference adapter enables original effects by default and pauses and clears on disable', async () => {
  const { dom, w, toggle } = await setup({ reduced: true });
  const calls = []; class MockFX { constructor(config) { calls.push(['new', config]); } setPaused(...args) { calls.push(['pause', ...args]); } }
  w.MinxiPointerEffects(MockFX);
  assert(toggle.checked); assert.equal(calls.length, 1);
  assert.equal(calls[0][1].outputCompositing, 'browser-overlay');
  assert.equal(calls[0][1].hostCompositing, 'screen');
  assert.equal(calls[0][1].trailAlways, false);
  assert.equal(calls[0][1].touchAction, 'auto');
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change'));
  assert.equal(w.localStorage.getItem('minxi.pointer-effects'), 'off');
  assert.equal(calls[1][1], true); assert.equal(calls[1][2].clear, true);
  toggle.checked = true; toggle.dispatchEvent(new w.Event('change'));
  assert.equal(calls[2][1], false); assert.equal(calls.filter(c => c[0] === 'new').length, 1);
  dom.window.close();
});

test('disabled preference delays initialization and storage changes synchronize tabs', async () => {
  const { dom, w, toggle } = await setup({ stored: 'off' });
  const calls = []; class MockFX { constructor() { calls.push('new'); } setPaused(value) { calls.push(value); } }
  w.MinxiPointerEffects(MockFX);
  assert.equal(toggle.checked, false); assert.deepEqual(calls, []);
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'minxi.pointer-effects', newValue: 'on' }));
  assert(toggle.checked); assert.deepEqual(calls, ['new']);
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'minxi.pointer-effects', newValue: 'off' }));
  assert.equal(toggle.checked, false); assert.deepEqual(calls, ['new', true]);
  dom.window.close();
});

test('vendored ba-click-fx initializes and handles real input with Canvas 2D fallback', async () => {
  const { dom, w, toggle } = await setup();
  w.structuredClone = globalThis.structuredClone;
  w.PointerEvent = w.MouseEvent;
  w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1024, height: 768, right: 1024, bottom: 768 });
  const noop = () => {};
  let draws = 0;
  const ctx = new Proxy({
    canvas: { width: 1024, height: 768 },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createConicGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    getImageData: (_x, _y, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    drawImage: () => { draws++; }, fill: () => { draws++; }, stroke: () => { draws++; },
    measureText: () => ({ width: 0 }),
  }, { get: (obj, prop) => obj[prop] ?? noop, set: (obj, prop, value) => { obj[prop] = value; return true; } });
  w.HTMLCanvasElement.prototype.getContext = function(type) { return type === '2d' ? ctx : null; };
  const bundled = await build({ entryPoints: ['themes/minxi/source/js/pointer-effects-init.js'], bundle: true, format: 'iife', write: false });
  w.eval(bundled.outputFiles[0].text);
  assert(w.document.querySelector('canvas'), 'the upstream library creates the overlay');
  function fire(type, x, y) {
    const e = new w.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 });
    Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
    w.document.dispatchEvent(e);
  }
  fire('pointerdown', 100, 100); fire('pointermove', 150, 130); fire('pointerup', 150, 130);
  await new Promise(resolve => setTimeout(resolve, 150));
  assert(draws > 0, 'effect renderer draws after pointer input');
  const beforeWallpaper = draws;
  w.document.documentElement.dataset.wallpaper = 'on';
  fire('pointerdown', 250, 180); fire('pointerup', 250, 180);
  await new Promise(resolve => setTimeout(resolve, 100));
  assert(draws > beforeWallpaper, 'drawing continues after wallpaper state changes');
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change'));
  const afterDisable = draws;
  fire('pointerdown', 300, 200);
  await new Promise(resolve => setTimeout(resolve, 80));
  dom.window.close();
  assert.equal(draws, afterDisable, 'disabled effects do not draw after input');
});
