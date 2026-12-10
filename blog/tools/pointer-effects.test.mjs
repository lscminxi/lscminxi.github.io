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
  const calls = []; class MockFX { constructor(config) { calls.push(['new', config]); } setFxParam(...args) { calls.push(['param', ...args]); } setPaused(...args) { calls.push(['pause', ...args]); } }
  w.MinxiPointerEffects(MockFX);
  assert(toggle.checked); assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], ['param', 'bloom.resolutionScale', 0.3]);
  assert.equal(calls[0][1].outputCompositing, 'browser-overlay');
  assert.equal(calls[0][1].hostCompositing, 'screen');
  assert.equal(calls[0][1].trailAlways, false);
  assert.equal(calls[0][1].touchAction, 'auto');
  assert.equal(calls[0][1].inputSamplingRate, 60);
  assert.equal(calls[0][1].maxDpr, 1);
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change'));
  assert.equal(w.localStorage.getItem('minxi.pointer-effects'), 'off');
  assert.equal(calls[2][1], true); assert.equal(calls[2][2].clear, true);
  toggle.checked = true; toggle.dispatchEvent(new w.Event('change'));
  assert.equal(calls[3][1], false); assert.equal(calls.filter(c => c[0] === 'new').length, 1);
  dom.window.close();
});

test('disabled preference delays initialization and storage changes synchronize tabs', async () => {
  const { dom, w, toggle } = await setup({ stored: 'off' });
  const calls = []; class MockFX { constructor() { calls.push('new'); } setFxParam() {} setPaused(value) { calls.push(value); } }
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
  const bundled = await build({ entryPoints: ['client/pointer-effects-entry.js'], bundle: true, format: 'iife', write: false });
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


test('background tab pauses rendering and preserves user preference on return', async () => {
  const { dom, w, toggle } = await setup();
  let hidden = false; Object.defineProperty(w.document, 'hidden', { get: () => hidden });
  const calls = []; class MockFX { setFxParam() {} setPaused(...args) { calls.push(args); } }
  w.MinxiPointerEffects(MockFX);
  hidden = true; w.document.dispatchEvent(new w.Event('visibilitychange'));
  assert.equal(calls.at(-1)[0], true); assert.equal(calls.at(-1)[1].clear, true);
  hidden = false; w.document.dispatchEvent(new w.Event('visibilitychange')); assert.equal(calls.at(-1)[0], false);
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change'));
  hidden = true; w.document.dispatchEvent(new w.Event('visibilitychange'));
  hidden = false; w.document.dispatchEvent(new w.Event('visibilitychange'));
  assert.equal(calls.at(-1)[0], true); assert.equal(toggle.checked, false);
  dom.window.close();
});

test('admin preview iframe forwards input in parent viewport coordinates and reattaches after load', async () => {
  const { dom, w, toggle } = await setup();
  const iframe = w.document.createElement('iframe'); iframe.id = 'post-preview'; w.document.body.append(iframe);
  iframe.getBoundingClientRect = () => ({ left: 100, top: 200 });
  const calls = []; class MockFX {
    setFxParam() {}
    pointerDown(p) { calls.push(['down', p.x, p.y, p.pointerId]); return true; }
    pointerMove(p) { calls.push(['move', p.x, p.y, p.pointerId]); }
    pointerUp(id) { calls.push(['up', id]); }
    pointerCancel(id) { calls.push(['cancel', id]); }
    setPaused() {}
  }
  w.MinxiPointerEffects(MockFX);
  const fire = (type, x, y) => {
    const e = new w.MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 7 }, pointerType: { value: 'mouse' } });
    iframe.contentDocument.dispatchEvent(e);
  };
  fire('pointermove', 5, 5); assert.equal(calls.length, 0, 'hover does not forward movement');
  fire('pointerdown', 10, 20); fire('pointermove', 30, 40); fire('pointerup', 30, 40);
  assert.deepEqual(calls, [['down', 110, 220, 7], ['move', 130, 240, 7], ['up', 7]]);
  iframe.dispatchEvent(new w.Event('load')); fire('pointerdown', 1, 2); assert.equal(calls.length, 4, 'load does not duplicate listeners');
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change')); fire('pointerdown', 1, 2); assert.equal(calls.length, 4);
  dom.window.close();
});

test('admin loads the same bundle and exposes the shared setting', async () => {
  const html = await readFile('source/admin/index.html', 'utf8');
  const dom = new JSDOM(html);
  assert(dom.window.document.querySelector('#pointer-effects-enabled'));
  assert(dom.window.document.querySelector('script[src^="/js/pointer-effects-bundle.js"]'));
  dom.window.close();
});


test('high-refresh requests render at around 60 Hz without slowing elapsed animation time', async () => {
  const { dom, w } = await setup();
  w.structuredClone = globalThis.structuredClone;
  const noop = () => {};
  const ctx = new Proxy({
    canvas: { width: 1024, height: 768 },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    getImageData: (_x, _y, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    createConicGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 0 }),
  }, { get: (o, k) => o[k] ?? noop, set: (o, k, v) => { o[k] = v; return true; } });
  w.HTMLCanvasElement.prototype.getContext = function(type) { return type === '2d' ? ctx : null; };
  w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1024, height: 768, right: 1024, bottom: 768 });
  let now = 1000, id = 0; const frames = new Map();
  Object.defineProperty(w.performance, 'now', { value: () => now });
  w.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
  w.cancelAnimationFrame = id => frames.delete(id);
  const result = await build({ stdin: { contents: "import { BAClickFX } from './themes/minxi/source/vendor/ba-click-fx/ba-click-fx.js'; window.TestFX = BAClickFX;", resolveDir: process.cwd() }, bundle: true, format: 'iife', write: false });
  w.eval(result.outputFiles[0].text);
  const fx = new w.TestFX({ inputSource: 'manual', effectBackend: 'canvas2d', bloomBackend: 'native' });
  try {
    fx.pointerDown({ x: 100, y: 100, pointerId: 1 });
    fx.pointerUp(1);
    let renders = 0, previous = fx.lastFrameTime;
    for (let i = 0; i < 30; i++) {
      const [key, callback] = frames.entries().next().value; frames.delete(key);
      now += 1000 / 120; callback(now);
      if (fx.lastFrameTime !== previous) { renders++; previous = fx.lastFrameTime; }
    }
    assert(renders >= 12 && renders <= 16, `expected about 15 renders, got ${renders}`);
    assert(fx.clickTimeMs >= 230 && fx.clickTimeMs <= 260, `animation should advance by wall time, got ${fx.clickTimeMs}`);
    fx.setPaused(true, { clear: true }); assert.equal(frames.size, 0);
    fx.setPaused(false); fx.pointerDown({ x: 100, y: 100, pointerId: 1 }); fx.pointerUp(1);
    renders = 0; previous = fx.lastFrameTime;
    for (let i = 0; i < 30; i++) {
      const [key, callback] = frames.entries().next().value; frames.delete(key);
      now += 1000 / 75; callback(now);
      if (fx.lastFrameTime !== previous) { renders++; previous = fx.lastFrameTime; }
    }
    assert(renders >= 22 && renders <= 25, `75 Hz should stay near 60 fps, got ${renders} renders`);
    fx.setPaused(true, { clear: true }); assert.equal(frames.size, 0);
  } finally { fx.destroy(); dom.window.close(); }
});
