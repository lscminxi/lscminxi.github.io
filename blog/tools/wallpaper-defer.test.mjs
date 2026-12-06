import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
for (const path of ['public/index.html', 'public/admin/index.html']) {
  test(`${path}: delay wallpaper until after initial paint, with bounded fallback`, async () => {
    const html = await readFile(path, 'utf8');
    const script = html.match(/<script>\s*\/\/ 先绘制[\s\S]*?<\/script>/)?.[0].replace(/^<script>|<\/script>$/g, '');
    assert(script, 'load gate exists in the built page');
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only' });
    const w = dom.window;
    const frames = [], timers = [], idle = [];
    w.requestAnimationFrame = (fn) => frames.push(fn);
    w.requestIdleCallback = (fn) => idle.push(fn);
    w.setTimeout = (fn, delay) => { timers.push({ fn, delay }); return timers.length; };
    w.eval(script);
    assert(w.document.documentElement.hasAttribute('data-wallpaper-pending'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    assert.equal(frames.length, 1);
    frames.shift()();
    assert(w.document.documentElement.hasAttribute('data-wallpaper-pending'));
    frames.shift()();
    assert(w.document.documentElement.hasAttribute('data-wallpaper-pending'));
    idle.shift()();
    assert(!w.document.documentElement.hasAttribute('data-wallpaper-pending'));
    assert(timers.some((timer) => timer.delay === 1500), 'background tabs have a bounded timer fallback');
    dom.window.close();
  });
}
test('the default wallpaper stays enabled without JavaScript and is blocked only while pending', () => {
  assert.match(css, /html\[data-wallpaper="on"\] body::before\s*\{[^}]*background-image:\s*var\(--wallpaper-image/);
  assert.match(css, /html\[data-wallpaper="on"\]\[data-wallpaper-pending\] body::before\s*\{\s*background-image:\s*none/);
});
