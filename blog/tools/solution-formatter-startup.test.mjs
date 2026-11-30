import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';

test('formatter mounts even when browser storage is unavailable', async () => {
  const html = await readFile('source/solution-formatter/index.html', 'utf8');
  assert.match(html, /正在加载格式化器/);
  assert.match(html, /打开原版格式化器/);
  const src = html.match(/src="\.\/assets\/([^"]+\.js)"/)?.[1];
  assert(src, 'Vite entry script is present');
  const bundle = await readFile(`source/solution-formatter/assets/${src}`, 'utf8');
  const { code } = await transform(bundle, { format: 'iife' });
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://example.com/solution-formatter/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  try {
    const w = dom.window;
    Object.defineProperty(w, 'localStorage', { get() { throw new Error('storage disabled'); } });
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.eval(code);
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.match(w.document.querySelector('#app').textContent, /格式化并展示差异/);
    assert(w.document.querySelector('.cm-content'), 'CodeMirror editor is mounted');
  } finally { dom.window.close(); }
});
