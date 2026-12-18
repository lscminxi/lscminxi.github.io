import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

async function setup(source) {
  const dom = new JSDOM('<!doctype html><div class="editor-page"><div class="body-tools"><button id="tool">插入</button></div><div class="writing-workspace" data-mode="preview"><textarea></textarea></div></div>', { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.structuredClone = globalThis.structuredClone;
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.eval(await readFile('../desktop-editor/generated/vendor/muya/core.js', 'utf8'));
  w.eval(await readFile('../desktop-editor/generated/js/rich-editor.js', 'utf8'));
  const workspace = w.document.querySelector('.writing-workspace');
  const field = workspace.querySelector('textarea'); field.value = source;
  const base = w.MinxiMuyaCore.Muya;
  let instance;
  w.MinxiMuyaCore.Muya = class extends base { constructor(...args) { super(...args); instance = this; } };
  const adapter = w.MinxiRichEditor({ workspace, field }); adapter.updateMode();
  return { dom, w, workspace, field, adapter, get instance() { return instance; } };
}

test('real MarkText Muya initializes as an editable document without rewriting source', async () => {
  const ctx = await setup('# 标题\n\n一段 **文字**');
  try {
    assert.equal(ctx.workspace.dataset.rich, 'ready');
    assert(ctx.workspace.querySelector('.mu-container [contenteditable="true"]'));
    assert(ctx.workspace.querySelector('strong'));
    assert.equal(ctx.field.value, '# 标题\n\n一段 **文字**');
    assert.equal(ctx.w.document.querySelector('#tool').disabled, true);
    ctx.workspace.dataset.mode = 'render'; ctx.adapter.updateMode();
    assert.equal(ctx.w.document.querySelector('#tool').disabled, false);
    assert.equal(ctx.field.value, '# 标题\n\n一段 **文字**');
  } finally { ctx.dom.window.close(); }
});

test('custom syntax and non-round-trippable Markdown fall back without altering content', async () => {
  for (const source of [':::info[提示]\n内容\n:::', '```graph\nnode: A\n```', '<!-- more -->\n\n内容', 'foo\n\n\nbar']) {
    const ctx = await setup(source);
    try { assert.equal(ctx.workspace.dataset.rich, 'source'); assert.equal(ctx.field.value, source); assert.match(ctx.workspace.querySelector('.minxi-rich-notice').textContent, /源码编辑/); }
    finally { ctx.dom.window.close(); }
  }
});

test('typing in the real Muya editor updates the source and preserves it across mode switches', async () => {
  const ctx = await setup('hello');
  try {
    const content = ctx.workspace.querySelector('.mu-paragraph-content');
    const text = content.querySelector('.mu-plain-text').firstChild;
    content.focus(); ctx.w.getSelection().collapse(text, 5);
    text.textContent = 'hello!'; ctx.w.getSelection().collapse(text, 6);
    content.dispatchEvent(new ctx.w.InputEvent('input', { bubbles: true, inputType: 'insertText', data: '!' }));
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(ctx.field.value, 'hello!');
    ctx.workspace.dataset.mode = 'render'; ctx.adapter.updateMode();
    assert.equal(ctx.field.value, 'hello!');
    ctx.workspace.dataset.mode = 'preview'; ctx.adapter.updateMode();
    assert.equal(ctx.workspace.dataset.rich, 'ready', ctx.workspace.querySelector('.minxi-rich-notice').textContent);
    assert(ctx.workspace.querySelector('.mu-container').textContent.includes('hello!'));
  } finally { ctx.dom.window.close(); }
});

test('preview toggle waits for the pending Muya keystroke and preserves it', async () => {
  const html = await readFile('../desktop-editor/ui/index.html', 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/editor/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.structuredClone = globalThis.structuredClone;
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.eval(await readFile('../desktop-editor/generated/vendor/muya/core.js', 'utf8'));
  w.eval(await readFile('../desktop-editor/generated/js/rich-editor.js', 'utf8'));
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('themes/minxi/source/js/editor.js', 'utf8'));
  await new Promise(resolve => setTimeout(resolve, 80));
  const doc = w.document, field = doc.querySelector('#public-f-body');
  field.value = 'hello'; field.dispatchEvent(new w.Event('input', { bubbles: true }));
  doc.querySelector('[data-editor-mode="preview"]').click();
  const workspace = doc.querySelector('#public-writing-workspace');
  assert.equal(workspace.dataset.rich, 'ready');
  const content = workspace.querySelector('.mu-paragraph-content'), text = content.querySelector('.mu-plain-text').firstChild;
  content.focus(); w.getSelection().collapse(text, 5); text.textContent = 'hello!'; w.getSelection().collapse(text, 6);
  content.dispatchEvent(new w.InputEvent('input', { bubbles: true, inputType: 'insertText', data: '!' }));
  const toggle = doc.querySelector('[data-editor-toggle-preview]'); toggle.click();
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(field.value, 'hello!'); assert.equal(workspace.dataset.mode, 'render');
  assert.equal(toggle.textContent, '返回所见即写');
  toggle.click(); assert.equal(workspace.dataset.mode, 'preview');
  assert.equal(workspace.dataset.rich, 'ready');
  assert(workspace.querySelector('.mu-container').textContent.includes('hello!'));
  dom.window.close();
});

test('admin has one preview toggle and does not attach duplicate toggle handlers', async () => {
  const html = await readFile('source/admin/index.html', 'utf8');
  const js = await readFile('source/admin/admin.js', 'utf8');
  const document = new JSDOM(html).window.document;
  assert.equal(document.querySelectorAll('[data-editor-toggle-preview]').length, 1);
  assert.equal((js.match(/querySelector\('\[data-editor-toggle-preview\]'\)\?\.addEventListener/g) || []).length, 1);
});

test('external source replacement and preview toggles do not accumulate editor toolbars', async () => {
  const ctx = await setup('第一篇');
  try {
    const before = ctx.w.document.querySelectorAll('.mu-float-wrapper').length;
    ctx.field.value = '第二篇'; ctx.field.dispatchEvent(new ctx.w.Event('input', { bubbles: true }));
    assert.equal(ctx.workspace.dataset.rich, 'ready'); assert(ctx.workspace.textContent.includes('第二篇'));
    for (let i = 0; i < 3; i++) {
      ctx.workspace.dataset.mode = 'render'; ctx.adapter.updateMode();
      ctx.workspace.dataset.mode = 'preview'; ctx.adapter.updateMode();
      assert.equal(ctx.workspace.dataset.rich, 'ready');
    }
    assert.equal(ctx.w.document.querySelectorAll('.mu-float-wrapper').length, before);
    assert.equal(ctx.field.value, '第二篇');
  } finally { ctx.dom.window.close(); }
});
