import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const wait = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));
async function editor(draft, setup) {
  const html = await readFile('public/editor/index.html', 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/editor/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.fetch = () => { throw new Error('Editor must not upload drafts'); };
  w.confirm = () => true;
  setup?.(w);
  if (draft) w.localStorage.setItem('minxi.public.editor.draft', JSON.stringify(draft));
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('../desktop-editor/generated/js/latex-catalog.js', 'utf8'));
  w.eval(await readFile('themes/minxi/source/js/editor.js', 'utf8'));
  await wait();
  return dom;
}
function loadPreview(w) {
  const frame = w.document.querySelector('#public-post-preview');
  assert(frame.srcdoc.includes('article-content'));
  frame.contentDocument.open(); frame.contentDocument.write(frame.srcdoc); frame.contentDocument.close();
  frame.dispatchEvent(new w.Event('load'));
  return frame.contentDocument;
}
test('local editor restores legacy drafts, previews formatted content and keeps local metadata', async () => {
  const dom = await editor({ text: '旧草稿', savedAt: '2020-01-01' });
  const w = dom.window, d = w.document;
  assert.equal(d.querySelector('#public-f-body').value, '旧草稿');
  let doc = loadPreview(w);
  assert(doc.querySelector('.article-content').textContent.includes('旧草稿'));
  d.querySelector('#public-f-title').value = '新标题';
  d.querySelector('#public-f-title').dispatchEvent(new w.Event('input'));
  d.querySelector('#public-f-description').value = '摘要';
  const body = d.querySelector('#public-f-body');
  body.value = '设 $B=\n\\begin{bmatrix}\n1&1\\\\\n1&0\n\\end{bmatrix}$。\n\n:::info[提示]\n内容\n:::';
  body.dispatchEvent(new w.Event('input'));
  await wait();
  doc = d.querySelector('#public-post-preview').contentDocument;
  assert.equal(doc.querySelectorAll('.katex-error').length, 0);
  assert(doc.querySelector('.katex'));
  assert(doc.querySelector('details.fold-box'));
  assert.equal(doc.querySelector('h1').textContent, '新标题');
  assert.equal(doc.querySelector('.article-description').textContent, '摘要');
  d.querySelector('#public-save-post').click();
  const saved = JSON.parse(w.localStorage.getItem('minxi.public.editor.draft'));
  assert.equal(saved.text, body.value); assert.equal(saved.title, '新标题'); assert.equal(saved.description, '摘要');
  assert.equal(d.querySelector('#public-post-preview').getAttribute('sandbox'), 'allow-same-origin');
  dom.window.close();
});
test('insert tools, modes, graph writeback, and clearing draft work without network', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  loadPreview(w);
  const body = d.querySelector('#public-f-body');
  d.querySelector('#public-insert-math').click();
  assert(body.value.includes('\\sum')); assert(body.value.includes('\\frac'));
  d.querySelector('[data-editor-mode="edit"]').click();
  assert.equal(d.querySelector('#public-writing-workspace').dataset.mode, 'edit');
  const graph = d.querySelector('#public-insert-graph'); graph.value = 'reader'; graph.dispatchEvent(new w.Event('change'));
  await wait();
  const doc = d.querySelector('#public-post-preview').contentDocument;
  assert(doc.querySelector('.md-graph'));
  doc.dispatchEvent(new w.CustomEvent('minxi:graph-positions', { detail: { graphIndex: 0, positions: { A: { x: 12, y: 23 } } } }));
  assert.match(body.value, /node: A[^\n]*x=12 ; y=23/);
  d.querySelector('#public-save-post').click();
  assert(w.localStorage.getItem('minxi.public.editor.draft').includes('x=12'));
  d.querySelector('#editor-clear-local').click(); await wait();
  assert.equal(body.value, ''); assert.equal(w.localStorage.getItem('minxi.public.editor.draft'), null);
  assert(doc.querySelector('.preview-empty'));
  dom.window.close();
});

test('LaTeX picker filters, navigates and inserts at the saved selection', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  loadPreview(w);
  const body = d.querySelector('#public-f-body');
  body.value = '前后'; body.setSelectionRange(1, 1); body.focus();
  body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true }));
  assert.equal(d.querySelector('#public-latex-picker').hidden, false);
  const search = d.querySelector('#public-latex-symbol-search');
  search.value = 'alpha'; search.dispatchEvent(new w.Event('input'));
  assert(d.querySelector('.latex-symbol-card .katex'));
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(body.value, '前\\alpha后');
  assert.equal(d.querySelector('#public-latex-picker').hidden, true);
  dom.window.close();
});

test('storage failures are reported rather than claiming a successful save', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  Object.defineProperty(w.Storage.prototype, 'setItem', { configurable: true, value() { throw new Error('quota'); } });
  d.querySelector('#public-save-post').click();
  assert.match(d.querySelector('#editor-save-status').textContent, /保存失败/);
  dom.window.close();
});

test('public editor has the same adjustable end-of-document overscroll as admin', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  const field = d.querySelector('#public-f-body');
  field.value = '第一行\n最后一行';
  field.style.fontSize = '10px'; field.style.lineHeight = '20px'; field.style.paddingTop = '10px';
  Object.defineProperty(field, 'clientHeight', { configurable: true, get: () => 400 });
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(field.style.paddingBottom, '370px');
  assert.equal(field.value, '第一行\n最后一行');
  Object.defineProperty(field, 'clientHeight', { configurable: true, get: () => 220 });
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(field.style.paddingBottom, '190px');
  dom.window.close();
});


test('overscroll recalculates when the editor changes size without a window resize', async () => {
  let notify;
  const dom = await editor(null, (w) => {
    w.ResizeObserver = class { constructor(callback) { notify = callback; } observe() {} };
  });
  const field = dom.window.document.querySelector('#public-f-body');
  field.style.fontSize = '10px'; field.style.lineHeight = '20px'; field.style.paddingTop = '10px';
  Object.defineProperty(field, 'clientHeight', { configurable: true, get: () => 300 });
  notify();
  assert.equal(field.style.paddingBottom, '270px');
  dom.window.close();
});

test('preview scroll cannot pull the public editor into the bottom padding', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  const doc = loadPreview(w), field = d.querySelector('#public-f-body');
  field.value = '第一行\n第二行';
  doc.querySelector('.article-content').innerHTML = '<p data-source-line="1" data-source-end-line="2">内容</p>';
  if (!doc.scrollingElement) Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  let editorTop = 200, previewTop = 200;
  Object.defineProperties(field, { scrollHeight: { configurable: true, get: () => 1400 }, clientHeight: { configurable: true, get: () => 400 }, scrollTop: { configurable: true, get: () => editorTop, set: v => { editorTop = v; } } });
  Object.defineProperties(doc.scrollingElement, { scrollHeight: { configurable: true, get: () => 600 }, clientHeight: { configurable: true, get: () => 400 }, scrollTop: { configurable: true, get: () => previewTop, set: v => { previewTop = v; } } });
  field.style.paddingBottom = '350px';
  doc.dispatchEvent(new w.Event('scroll'));
  await wait(100);
  assert.equal(editorTop, 200);
  dom.window.close();
});


test('public editor inserts warning and error fold boxes locally', async () => {
  for (const kind of ['warning', 'error']) {
    const dom = await editor();
    try {
      const w = dom.window;
      loadPreview(w);
      const select = w.document.querySelector('#public-insert-fold');
      select.value = kind;
      select.dispatchEvent(new w.Event('change'));
      assert(w.document.querySelector('#public-f-body').value.includes(`:::${kind}[`));
      await wait();
      assert(w.document.querySelector('#public-post-preview').contentDocument.querySelector(`details.fold-box--${kind}`));
    } finally { dom.window.close(); }
  }
});

test('all offline LaTeX picker symbols render and fraction templates include both arguments', async () => {
  const dom = await editor();
  try {
    const w = dom.window, d = w.document;
    const body = d.querySelector('#public-f-body');
    d.querySelector('#public-insert-latex-symbol').click();
    const grid = d.querySelector('#public-latex-symbol-grid');
    let cards = [...grid.querySelectorAll('.latex-symbol-card')];
    assert.equal(cards.length, 48, 'initial render is limited to one batch');
    for (let i = 0; i < 20; i++) {
      const old = cards.length; grid.dispatchEvent(new w.Event('scroll'));
      cards = [...grid.querySelectorAll('.latex-symbol-card')];
      if (cards.length === old) break;
    }
    assert(cards.length > 400, 'scrolling loads the full searchable catalog');
    const failed = cards.filter(card => card.querySelector('.katex-error')).map(card => card.querySelector('.latex-symbol-name').textContent);
    assert.deepEqual(failed, [], `Invalid KaTeX previews: ${failed.join(', ')}`);
    for (const command of ['\\frac', '\\dfrac', '\\tfrac', '\\cfrac']) {
      const search = d.querySelector('#public-latex-symbol-search');
      search.value = command;
      search.dispatchEvent(new w.Event('input', { bubbles: true }));
      const card = [...d.querySelectorAll('#public-latex-symbol-grid .latex-symbol-card')].find(item => item.querySelector('.latex-symbol-name').textContent === `${command}{}{}`);
      assert(card, `${command} has numerator and denominator`);
      assert(card.querySelector('.katex') && !card.querySelector('.katex-error'));
      card.click();
      assert(body.value.endsWith(`${command}{}{}`));
      assert.equal(body.selectionStart, body.value.length - 3, 'cursor is placed in numerator');
      body.value = ''; body.setSelectionRange(0, 0);
      d.querySelector('#public-insert-latex-symbol').click();
    }
  } finally { dom.window.close(); }
});


test('KaTeX catalog entries are searchable and insertable', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  try {
    assert(w.MinxiLatexCatalog.length > 400);
    d.querySelector('#public-insert-latex-symbol').click();
    const search = d.querySelector('#public-latex-symbol-search');
    search.value = 'mathfrak'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
    const card = [...d.querySelectorAll('.latex-symbol-card')].find(c => c.querySelector('.latex-symbol-name').textContent === '\\mathfrak{}');
    assert(card && card.querySelector('.katex') && !card.querySelector('.katex-error'));
    card.click();
    assert.equal(d.querySelector('#public-f-body').value, '\\mathfrak{}');
  } finally { dom.window.close(); }
});

test('combinatorics searches offer editable binomial and Stirling notation', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  try {
    const body = d.querySelector('#public-f-body'), search = d.querySelector('#public-latex-symbol-search');
    d.querySelector('#public-insert-latex-symbol').click();
    for (const [query, commands] of [
      ['binom', ['\\binom{}{}', '\\dbinom{}{}', '\\tbinom{}{}']],
      ['第一类斯特林数', ['\\left[ {n \\atop k} \\right]', 's(n,k)', 'c(n,k)']],
      ['第二类斯特林数', ['\\left\\{ {n \\atop k} \\right\\}', 'S(n,k)']],
      ['multinomial', ['\\binom{}{,}']],
    ]) {
      search.value = query; search.dispatchEvent(new w.Event('input', { bubbles: true }));
      const names = [...d.querySelectorAll('.latex-symbol-name')].map(el => el.textContent);
      for (const command of commands) assert(names.includes(command), `${query} should include ${command}`);
      assert.equal(d.querySelectorAll('.latex-symbol-card .katex-error').length, 0);
    }
    search.value = '第一类斯特林数'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
    const card = [...d.querySelectorAll('.latex-symbol-card')].find(el => el.querySelector('.latex-symbol-name').textContent.startsWith('\\left['));
    card.click(); assert.equal(body.value, '\\left[{{} \\atop {}}\\right]');
    assert.equal(body.selectionStart, body.value.indexOf('{}') + 1, 'cursor is placed in the first argument');
  } finally { dom.window.close(); }
});

test('keyboard navigation can reach LaTeX results beyond the initial batch', async () => {
  const dom = await editor(); const w = dom.window, d = w.document;
  try {
    d.querySelector('#public-insert-latex-symbol').click();
    const grid = d.querySelector('#public-latex-symbol-grid');
    const search = d.querySelector('#public-latex-symbol-search');
    assert.equal(grid.querySelectorAll('.latex-symbol-card').length, 48);
    for (let i = 0; i < 55; i++) search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    assert(grid.querySelectorAll('.latex-symbol-card').length > 48);
    const active = grid.querySelector('.latex-symbol-card.active');
    assert(active && Number(active.dataset.latexIndex) >= 48);
    const command = active.querySelector('.latex-symbol-name').textContent;
    search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    assert.equal(d.querySelector('#public-latex-symbol-command').textContent, command);
    assert(d.querySelector('#public-f-body').value.length > 0);
  } finally { dom.window.close(); }
});

test('website omits local-only editor bundles and keeps a basic picker and preview', async () => {
  const html = await readFile('public/editor/index.html', 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/editor/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  try {
    assert.equal(d.querySelector('[data-editor-mode="preview"]'), null);
    assert.equal(d.querySelector('script[src*="latex-catalog"]'), null);
    assert.equal(d.querySelector('script[src*="muya"]'), null);
    assert.equal(d.querySelector('script[src*="rich-editor"]'), null);
    w.eval(await readFile('source/admin/preview.js', 'utf8'));
    w.eval(await readFile('themes/minxi/source/js/editor.js', 'utf8'));
    d.querySelector('#public-insert-latex-symbol').click();
    const search = d.querySelector('#public-latex-symbol-search');
    search.value = '分数'; search.dispatchEvent(new w.Event('input'));
    assert(d.querySelector('.latex-symbol-card'));
    d.querySelector('[data-editor-toggle-preview]').click();
    assert.equal(d.querySelector('#public-writing-workspace').dataset.mode, 'render');
    assert.equal(d.querySelector('[data-editor-toggle-preview]').textContent, '返回编辑');
    d.querySelector('[data-editor-toggle-preview]').click();
    assert.equal(d.querySelector('#public-writing-workspace').dataset.mode, 'split');
  } finally { dom.window.close(); }
});
