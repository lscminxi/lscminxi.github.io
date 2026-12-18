const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('../../blog/node_modules/jsdom');
const root = path.join(__dirname, '..');
const wait = () => new Promise(r => setTimeout(r, 30));

test('desktop controller opens and saves Markdown without altering front matter or CRLF', async () => {
  const html = fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; const saves = [], dirty = [];
  const text = '---\r\ntitle: 测试\r\n---\r\n\r\n# 标题\r\n';
  w.desktopFiles = { open: async () => ({ name: 'test.md', text }), save: async (value, as) => { saves.push({ value, as }); return { name: 'test.md' }; }, setDirty: v => dirty.push(v) };
  w.confirm = () => true; w.alert = (msg) => { throw Error(msg); };
  w.eval(fs.readFileSync(path.join(root, 'desktop.js'), 'utf8'));
  if (w.document.readyState === 'loading') { w.document.dispatchEvent(new w.Event('DOMContentLoaded')); }
  w.document.querySelector('#desktop-open').click(); await wait();
  const field = w.document.querySelector('#public-f-body');
  assert.equal(field.value, text.replaceAll('\r\n', '\n'));
  w.document.querySelector('#desktop-save').click(); await wait();
  assert.equal(saves[0].value, text);
  field.value += '新增\n'; field.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(dirty.at(-1), true);
  w.document.querySelector('#desktop-save-as').click(); await wait();
  assert.equal(saves[1].as, true); assert.equal(saves[1].value, text + '新增\r\n'); assert.equal(dirty.at(-1), false);
  dom.window.close();
});

test('generated UI keeps editor dependencies local and hides separate metadata fields', () => {
  const doc = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8')).window.document;
  assert(doc.querySelector('.public-editor-meta').hidden);
  assert(doc.querySelector('script[src="/vendor/muya/core.js"]'));
  assert(doc.querySelector('script[src="/js/rich-editor.js"]'));
  assert(doc.querySelector('[data-editor-toggle-preview]'));
  assert.equal(doc.querySelector('#desktop-file-name').textContent, '');
  assert(doc.querySelector('#public-f-title')); assert(doc.querySelector('#public-f-description'));
  assert(doc.querySelector('#public-post-preview[sandbox="allow-same-origin"]'));
  for (const element of doc.querySelectorAll('script[src], link[href]')) assert.match(element.getAttribute('src') || element.getAttribute('href'), /^\//);
  assert.match(doc.querySelector('meta[http-equiv="Content-Security-Policy"]').content, /connect-src 'none'/);
});

test('cancelled save preserves dirty state and concurrent editing is not marked saved', async () => {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window; let finish; const dirties = []; let saveText;
  w.desktopFiles = { open: async () => null, save: text => { saveText = text; return new Promise(resolve => { finish = resolve; }); }, setDirty: value => dirties.push(value) };
  w.confirm = () => true; w.alert = () => {};
  w.eval(fs.readFileSync(path.join(root, 'desktop.js'), 'utf8'));
  if (w.document.readyState === 'loading') w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const field = w.document.querySelector('#public-f-body');
  field.value = 'first'; field.dispatchEvent(new w.Event('input'));
  w.document.querySelector('#desktop-save').click();
  field.value = 'second'; field.dispatchEvent(new w.Event('input'));
  finish({ name: 'test.md' }); await wait();
  assert.equal(saveText, 'first'); assert.equal(dirties.at(-1), true);
  w.document.querySelector('#desktop-save').click(); finish(null); await wait();
  assert.equal(dirties.at(-1), true);
  dom.window.close();
});

test('real website editor renders Markdown, math and plots using bundled local preview', async () => {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.fetch = () => { throw Error('network not permitted'); };
  w.desktopFiles = { open: async () => null, save: async () => null, setDirty() {} };
  w.eval(fs.readFileSync(path.join(root, 'ui/admin/preview.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(root, 'ui/js/editor.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(root, 'ui/desktop.js'), 'utf8'));
  await wait();
  const field = w.document.querySelector('#public-f-body');
  field.value = '# 标题\n\n公式 $x^2$\n\n```plot\nf=x^2\n```';
  field.dispatchEvent(new w.Event('input', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 100));
  // JSDOM does not load iframe srcdoc; call the same renderer the editor uses.
  const html = w.MinxiPreview.document({ body: field.value });
  assert.match(html, /katex/); assert.match(html, /md-plot/); assert.match(html, /标题/);
  dom.window.close();
});

test('desktop appearance controls persist and apply card appearance and accent', async () => {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.indexedDB = { open() { const request = {}; queueMicrotask(() => { request.error = Error('test unavailable'); request.onerror(); }); return request; } };
  w.eval(fs.readFileSync(path.join(root, 'appearance.js'), 'utf8'));
  const range = w.document.querySelector('#desktop-look-transparency');
  range.value = '50'; range.dispatchEvent(new w.Event('input'));
  const accent = w.document.querySelector('#desktop-look-accent'); accent.value = '#ea6ea8'; accent.dispatchEvent(new w.Event('input'));
  assert.equal(w.document.documentElement.style.getPropertyValue('--card-opacity'), '0.5');
  assert.equal(w.document.documentElement.style.getPropertyValue('--accent'), '#ea6ea8');
  assert.equal(JSON.parse(w.localStorage.getItem('minxi.desktop.appearance.v1')).transparency, 50);
  w.document.querySelector('#desktop-look-reset').click();
  assert.equal(w.document.documentElement.style.getPropertyValue('--accent'), '#f2a9d0');
  await wait(); dom.window.close();
});

test('zen mode has a visible exit control and returns to split mode', async () => {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.eval(fs.readFileSync(path.join(root, 'ui/admin/preview.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(root, 'ui/js/editor.js'), 'utf8'));
  await wait();
  w.document.querySelector('[data-editor-mode="zen"]').click();
  assert(w.document.body.classList.contains('zen-editing'));
  const exit = w.document.querySelector('.zen-exit'); assert.equal(exit.textContent, '退出纯净模式'); exit.click();
  assert.equal(w.document.querySelector('#public-writing-workspace').dataset.mode, 'split');
  assert(!w.document.body.classList.contains('zen-editing'));
  dom.window.close();
});

test('wallpaper import stores the original image and removal clears it', async () => {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window; let stored; let imageCalls = 0;
  const db = { close() {}, transaction() {
    const tx = { objectStore() { return {
      get() { const req = {}; queueMicrotask(() => { req.result = stored; tx.oncomplete(); }); return req; },
      put(value) { stored = value; const req = {}; queueMicrotask(() => tx.oncomplete()); return req; },
      delete() { stored = undefined; const req = {}; queueMicrotask(() => tx.oncomplete()); return req; },
    }; } }; return tx;
  } };
  w.indexedDB = { open() { const req = {}; queueMicrotask(() => { req.result = db; req.onsuccess(); }); return req; } };
  w.URL.createObjectURL = () => { imageCalls++; return 'blob:https://example.test/test'; }; w.URL.revokeObjectURL = () => {};
  w.createImageBitmap = async () => ({ close() {} });
  w.eval(fs.readFileSync(path.join(root, 'appearance.js'), 'utf8')); await wait();
  const input = w.document.querySelector('#desktop-wallpaper');
  const image = new w.File(['test image bytes'], 'wallpaper.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [image] }); input.dispatchEvent(new w.Event('change')); await wait();
  assert.equal(stored, image); assert.equal(imageCalls, 1);
  assert.match(w.document.body.style.backgroundImage, /^url\(/);
  w.document.querySelector('#desktop-wallpaper-remove').click(); await wait();
  assert.equal(stored, undefined); assert.equal(w.document.body.style.backgroundImage, '');
  dom.window.close();
});

test('Windows app and installer are configured with the supplied avatar icon', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.build.win.icon, 'assets/icon.ico');
  assert.equal(pkg.build.nsis.installerIcon, 'assets/icon.ico');
  assert(pkg.build.files.includes('assets/icon.ico'));
  const icon = fs.readFileSync(path.join(root, 'assets/icon.ico'));
  assert.deepEqual([...icon.subarray(0, 4)], [0, 0, 1, 0]);
});

test('desktop UI includes the complete offline catalog and rich editing mode', () => {
  const doc = new JSDOM(fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8')).window.document;
  assert(doc.querySelector('[data-editor-mode="preview"]'));
  assert(doc.querySelector('script[src="/js/latex-catalog.js"]'));
  const catalog = fs.readFileSync(path.join(root, 'ui/js/latex-catalog.js'), 'utf8');
  assert.match(catalog, /第二类斯特林数/);
  assert(fs.existsSync(path.join(root, 'ui/vendor/muya/core.js')));
});
