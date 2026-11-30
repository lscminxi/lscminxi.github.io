import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';

test('formatter mounts even when browser storage is unavailable', async () => {
  const html = await readFile('themes/minxi/layout/solution-formatter.ejs', 'utf8');
  assert.match(html, /正在加载格式化器/);
  const bundle = await readFile('source/formatter-app/assets/app.js', 'utf8');
  const { code } = await transform(bundle, { format: 'iife' });
  const dom = new JSDOM('<div id="solution-formatter-app"></div>', { url: 'https://example.com/solution-formatter/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  try {
    const w = dom.window;
    Object.defineProperty(w, 'localStorage', { get() { throw new Error('storage disabled'); } });
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.eval(code);
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.match(w.document.querySelector('#solution-formatter-app').textContent, /格式化并展示差异/);
    assert(w.document.querySelector('#solution-editor'), 'Markdown textarea is mounted');
  } finally { dom.window.close(); }
});

test('settings page exposes grouped math rules and persists changes', async () => {
  const { code } = await transform(await readFile('source/formatter-app/assets/app.js', 'utf8'), { format: 'iife' });
  const dom = new JSDOM('<div id="solution-formatter-app"></div>', { url: 'https://example.com/solution-formatter/#/config', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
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

test('formatter diff keeps the dark editor and navigation returns to toolbox', async () => {
  const { code } = await transform(await readFile('source/formatter-app/assets/app.js', 'utf8'), { format: 'iife' });
  const dom = new JSDOM('<div id="solution-formatter-app"></div>', { url: 'https://example.com/solution-formatter/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  try {
    const w = dom.window;
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.eval(code);
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(w.document.querySelector('#solution-editor').value, '', 'new drafts start empty');
    assert.equal(w.document.querySelector('.toolbox-back').href, 'https://example.com/toolbox/');
    const text = w.document.querySelector('#solution-formatter-app').textContent;
    assert.doesNotMatch(text, /QQ 群号|Vite mode|Commit Hash|By Imken|基于 Solution Formatter/);
    const input = w.document.querySelector('#solution-editor');
    input.value = '使用DFS算法';
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
    w.document.querySelector('.formatter-primary').click();
    await new Promise(resolve => setTimeout(resolve, 250));
    assert(w.document.querySelector('#editor .cm-mergeView'), 'diff view is displayed');
    assert.equal(w.document.querySelectorAll('#editor .cm-editor').length, 2);
    assert.match(w.document.querySelector('.formatter-primary').textContent, /返回编辑/);
  } finally { dom.window.close(); }
});

test('formatter is embedded in the blog layout and preserves an existing user draft', async () => {
  const html = await readFile('public/solution-formatter/index.html', 'utf8');
  assert.match(html, /class="site-header"/);
  assert.match(html, /class="page-heading"/);
  assert.match(html, /<h1>题解格式化工具<\/h1>/);
  assert.equal((html.match(/<!doctype html>/ig) || []).length, 1);
  assert.doesNotMatch(html, /A LITTLE MORE ABOUT ME/);
  const css = await readFile('source/formatter-app/assets/app.css', 'utf8');
  assert.match(css, /\.formatter-app\{[^}]*background:0 0/);
  const { code } = await transform(await readFile('source/formatter-app/assets/app.js', 'utf8'), { format: 'iife' });
  const dom = new JSDOM('<div id="solution-formatter-app"></div>', { url: 'https://example.com/solution-formatter/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  try {
    const w = dom.window;
    w.localStorage.setItem('minxi.solution-formatter.state', JSON.stringify({ code: '这是我自己写的题解', clangEnabled: false, clangConfig: '', enabledMathRules: [] }));
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.eval(code);
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(w.document.querySelector('#solution-editor').value, '这是我自己写的题解');
  } finally { dom.window.close(); }
});

test('previous unmodified example drafts are cleared without clearing user drafts', async () => {
  const legacy = await readFile('tools/fixtures/formatter-legacy-example.txt', 'utf8');
  const { code } = await transform(await readFile('source/formatter-app/assets/app.js', 'utf8'), { format: 'iife' });
  for (const [input, expected] of [
    [legacy, ''],
    [legacy.replace('# 题解格式化工具', '# 洛谷题解格式化器'), ''],
    [legacy + '\n我自己的补充', legacy + '\n我自己的补充'],
  ]) {
    const dom = new JSDOM('<div id="solution-formatter-app"></div>', { url: 'https://example.com/solution-formatter/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
    try {
      const w = dom.window;
      w.localStorage.setItem('minxi.solution-formatter.state', JSON.stringify({ code: input, clangEnabled: false, clangConfig: '', enabledMathRules: [] }));
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.eval(code);
      await new Promise(resolve => setTimeout(resolve, 120));
      assert.equal(w.document.querySelector('#solution-editor').value, expected);
    } finally { dom.window.close(); }
  }
});
