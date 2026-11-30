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
    assert(w.document.querySelector('#solution-editor'), 'Markdown textarea is mounted');
  } finally { dom.window.close(); }
});

test('settings page exposes grouped math rules and persists changes', async () => {
  const html = await readFile('source/solution-formatter/index.html', 'utf8');
  const src = html.match(/src="\.\/assets\/([^"]+\.js)"/)[1];
  const { code } = await transform(await readFile(`source/solution-formatter/assets/${src}`, 'utf8'), { format: 'iife' });
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://example.com/solution-formatter/#/config', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  try {
    const w = dom.window;
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.eval(code);
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(w.document.querySelectorAll('.settings-group').length, 3);
    const checkbox = w.document.querySelector('.settings-rule input');
    const checked = checkbox.checked;
    checkbox.click();
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.notEqual(checkbox.checked, checked);
    assert(w.localStorage.getItem('minxi.solution-formatter.state'));
    assert(w.document.querySelector('.settings-back'));
  } finally { dom.window.close(); }
});
