(() => {
  'use strict';
  function init() {
  const field = document.querySelector('#public-f-body');
  const title = document.querySelector('#desktop-file-name');
  const status = document.querySelector('#desktop-status');
  const open = document.querySelector('#desktop-open');
  const save = document.querySelector('#desktop-save');
  const saveAs = document.querySelector('#desktop-save-as');
  let saved = field.value;
  let savedBytes = '';
  let lineEnding = '\n';
  let busy = false;
  function sync() {
    const dirty = field.value !== saved;
    window.desktopFiles.setDirty(dirty);
    status.textContent = dirty ? '有未保存的更改' : '没有未保存的更改';
  }
  function setBusy(value) { busy = value; [open, save, saveAs].forEach(button => { button.disabled = value; }); }
  async function saveDocument(as) {
    if (busy) return;
    setBusy(true);
    if (['ready', 'fold'].includes(document.querySelector('#public-writing-workspace')?.dataset.rich)) await new Promise(resolve => requestAnimationFrame(resolve));
    // Commit an active inline-preview edit before taking the file snapshot.
    try { document.querySelector('#public-post-preview')?.contentDocument?.activeElement?.blur(); } catch {}
    const snapshot = field.value;
    const text = snapshot === saved ? savedBytes : (lineEnding === '\r\n' ? snapshot.replace(/\n/g, '\r\n') : snapshot);
    try {
      const result = await window.desktopFiles.save(text, as);
      if (result) { saved = snapshot; savedBytes = text; title.textContent = result.name; sync(); }
    } catch (error) { window.alert(`保存失败：${error.message}`); }
    finally { setBusy(false); }
  }
  open.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    if (['ready', 'fold'].includes(document.querySelector('#public-writing-workspace')?.dataset.rich)) await new Promise(resolve => requestAnimationFrame(resolve));
    if (field.value !== saved && !window.confirm('当前更改尚未保存，打开其他文件会替换当前内容。继续吗？')) { setBusy(false); return; }
    // Finish any inline block before freezing the editor while the native dialog is open.
    document.querySelector('#public-post-preview')?.contentDocument?.activeElement?.blur();
    const workspace = document.querySelector('#public-writing-workspace');
    workspace.inert = true;
    try {
      const result = await window.desktopFiles.open();
      if (!result) return;
      field.value = result.text; saved = field.value; savedBytes = result.text;
      lineEnding = result.text.includes('\r\n') && !/(^|[^\r])\n/.test(result.text) ? '\r\n' : '\n';
      title.textContent = result.name;
      field.dispatchEvent(new Event('input', { bubbles: true })); sync();
    } catch (error) { window.alert(`打开失败：${error.message}`); }
    finally { workspace.inert = false; setBusy(false); }
  });
  save.addEventListener('click', () => saveDocument(false));
  saveAs.addEventListener('click', () => saveDocument(true));
  field.addEventListener('input', sync);
  document.addEventListener('minxi:rich-input-pending', () => window.desktopFiles.setDirty(true));
  window.desktopFiles.onMenuAction?.(action => { if (action === 'open') open.click(); else saveDocument(action === 'save-as'); });
  document.querySelector('#desktop-rich-exit')?.addEventListener('click', () => document.querySelector('[data-editor-mode="split"]').click());
  document.querySelector('#desktop-rich-preview')?.addEventListener('click', () => document.querySelector('[data-editor-toggle-preview]').click());
  document.querySelector('#desktop-rich-save')?.addEventListener('click', () => saveDocument(false));
  const shortcut = event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); saveDocument(event.shiftKey); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o') { event.preventDefault(); open.click(); }
  };
  window.addEventListener('keydown', shortcut);
  const frame = document.querySelector('#public-post-preview');
  frame?.addEventListener('load', () => {
    try { frame.contentDocument?.addEventListener('keydown', shortcut); } catch {}
  });
  // A restored browser draft has not yet been saved to a Markdown file.
  saved = ''; sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
