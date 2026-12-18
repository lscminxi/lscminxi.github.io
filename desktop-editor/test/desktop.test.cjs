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
