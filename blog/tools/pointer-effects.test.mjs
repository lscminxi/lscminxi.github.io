import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

async function setup(reduced = false) {
  const dom = new JSDOM('<input id="pointer-effects-enabled" type="checkbox">', { url: 'https://example.test', runScripts: 'outside-only' });
  const w = dom.window;
  const motion = { matches: reduced, addEventListener(_name, fn) { this.change = fn; } };
  w.matchMedia = () => motion;
  const noop = () => {};
  let arcs = 0; const draws = [];
  const context = new Proxy({ drawImage: (...args) => draws.push(args), arc: (_x, _y, radius) => { assert(radius >= 0, 'Canvas cannot draw a negative radius'); arcs++; }, createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) }, { get: (obj, prop) => obj[prop] || noop, set: (obj, prop, value) => { obj[prop] = value; return true; } });
  w.HTMLCanvasElement.prototype.getContext = () => context;
  let id = 0; const frames = new Map();
  w.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
  w.cancelAnimationFrame = key => frames.delete(key);
  w.eval(await readFile('themes/minxi/source/js/ba-spark.js', 'utf8'));
  w.eval(await readFile('themes/minxi/source/js/pointer-effects.js', 'utf8'));
  function fire(type, x = 30, y = 40) {
    const event = new w.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
    w.document.dispatchEvent(event);
  }
  return { dom, w, motion, frames, fire, draws, arcCount: () => arcs };
}

test('BA canvas effects are default on, animate on demand and stop on disable', async () => {
  const { dom, w, frames, fire } = await setup();
  const toggle = w.document.querySelector('input'); assert(toggle.checked);
  assert.equal(frames.size, 0); fire('pointerdown');
  assert(w.document.querySelector('#minxi-ba-spark')); assert.equal(frames.size, 1);
  fire('pointermove', 100, 90); fire('pointerup');
  let timestamp = w.performance.now();
  for (let i = 0; i < 200 && frames.size; i++) {
    const [id, cb] = frames.entries().next().value; frames.delete(id); timestamp += 17; cb(timestamp);
  }
  assert.equal(frames.size, 0, 'animation stops when all particles expire');
  fire('pointerdown'); assert.equal(frames.size, 1);
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change'));
  assert.equal(w.localStorage.getItem('minxi.pointer-effects'), 'off'); assert.equal(frames.size, 0);
  fire('pointerdown'); assert.equal(frames.size, 0);
  dom.window.close();
});

test('BA effects ignore reduced-motion preference but respect changes across tabs', async () => {
  const { dom, w, motion, frames, fire } = await setup(true);
  fire('pointerdown'); assert(w.document.querySelector('canvas')); assert.equal(frames.size, 1);
  motion.matches = false;
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'minxi.pointer-effects', newValue: 'off' }));
  assert.equal(frames.size, 0);
  fire('pointerdown'); assert.equal(frames.size, 0); assert.equal(w.document.querySelector('input').checked, false);
  dom.window.close();
});

test('a frame timestamp earlier than the pointer event never poisons later effects, including after wallpaper loads', async () => {
  const { dom, w, frames, fire, arcCount } = await setup();
  fire('pointerdown');
  const [firstId, first] = frames.entries().next().value; frames.delete(firstId);
  let timestamp = w.performance.now() - 10;
  first(timestamp);
  for (let i = 0; i < 100 && frames.size; i++) {
    const [id, cb] = frames.entries().next().value; frames.delete(id); timestamp += 17; cb(timestamp);
  }
  assert.equal(frames.size, 0);
  const before = arcCount(); assert(before > 0);
  w.document.documentElement.dataset.wallpaper = 'on';
  fire('pointerdown', 80, 90); assert.equal(frames.size, 1);
  const [id, cb] = frames.entries().next().value; frames.delete(id); cb(w.performance.now() + 17);
  assert(arcCount() > before, 'the renderer still draws after wallpaper is enabled');
  dom.window.close();
});

test('pointer listeners still run when page widgets stop bubbling', async () => {
  const { dom, w, frames } = await setup();
  const button = w.document.createElement('button'); w.document.body.append(button);
  button.addEventListener('pointerdown', e => e.stopPropagation());
  const event = new w.MouseEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50 });
  Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
  button.dispatchEvent(event);
  assert.equal(frames.size, 1);
  dom.window.close();
});


test('BASpark uses upstream dirty rectangles and clears before re-enabling', async () => {
  const { dom, w, frames, fire, draws } = await setup();
  w.devicePixelRatio = 2;
  fire('pointerdown', 100, 100);
  let timestamp = w.performance.now();
  for (let i = 0; i < 4; i++) {
    const [id, cb] = frames.entries().next().value; frames.delete(id); timestamp += 17; cb(timestamp);
  }
  assert(draws.some(args => args.length === 9 && args[3] < w.innerWidth * 2), 'later frames only copy dirty areas');
  const toggle = w.document.querySelector('input');
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change')); assert.equal(frames.size, 0);
  toggle.checked = true; toggle.dispatchEvent(new w.Event('change'));
  fire('pointerdown', 300, 200); assert.equal(frames.size, 1);
  const [id, cb] = frames.entries().next().value; frames.delete(id); cb(w.performance.now() + 17);
  assert(draws.at(-1)[3] === w.innerWidth * 2, 'first frame after clearing redraws the full canvas');
  dom.window.close();
});
