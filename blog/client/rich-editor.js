// The textarea stays authoritative. Unsafe/custom Markdown remains source-only.
(() => {
  'use strict';
  const unsupported = /^(?:\s*:::[^\n]*|\s*`{3,}\s*(?:plot|graph|grap|mermaid|reader)\b|\s*~{3,}\s*(?:plot|graph|grap|mermaid|reader)\b|\s*<!--)/im;
  window.MinxiRichEditor = ({ workspace, field }) => {
    let editor = null, host = null, fromEditor = false, trailing = false, synced = '';
    const notice = document.createElement('p');
    notice.className = 'minxi-rich-notice muted small'; notice.setAttribute('role', 'status');
    workspace.prepend(notice);
    const controls = workspace.closest('.editor-page, #view-editor')?.querySelectorAll('.body-tools > button, .body-tools > select') || [];
    function setControls(enabled) {
      for (const control of controls) {
        if (!enabled && !control.disabled) { control.disabled = true; control.dataset.richDisabled = 'true'; }
        else if (enabled && control.dataset.richDisabled === 'true') { control.disabled = false; delete control.dataset.richDisabled; }
      }
    }
    function fallback(reason) {
      setControls(true); workspace.dataset.rich = 'source'; notice.textContent = reason;
      document.body.classList.remove('minxi-rich-active');
    }
    function sync() {
      if (!editor || field.value !== synced) return;
      try {
        let markdown = editor.getMarkdown();
        if (trailing && markdown.endsWith('\n')) markdown = markdown.slice(0, -1);
        if (markdown === field.value) return;
        fromEditor = true; field.value = markdown; synced = markdown;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        if (unsupported.test(markdown) && workspace.dataset.mode === 'preview') fallback('文章含自定义语法或注释，暂以源码编辑以保护原文；可点击「预览」查看效果。');
      } catch { fallback('编辑组件发生错误，已保留最后同步的源码。'); }
      finally { fromEditor = false; }
    }
    function start() {
      const source = field.value;
      if (!window.MinxiMuyaCore?.Muya) return fallback('所见即写组件未加载，已保留源码编辑。');
      if (unsupported.test(source)) return fallback('文章含自定义语法或注释，暂以源码编辑以保护原文；可点击「预览」查看效果。');
      try {
        if (!editor) {
          host = document.createElement('div'); host.className = 'minxi-rich-editor'; host.setAttribute('aria-label', '所见即写编辑区'); workspace.append(host);
          editor = new window.MinxiMuyaCore.Muya(host, { markdown: source, math: true, frontMatter: true, disableHtml: true, spellcheckEnabled: false });
          if (window.MinxiMuyaCore.zh) editor.locale(window.MinxiMuyaCore.zh);
          editor.init(); host = editor.domNode;
          host.addEventListener('input', () => document.dispatchEvent(new Event('minxi:rich-input-pending')));
          editor.on('json-change', sync);
        } else if (source !== synced) editor.setContent(source, false);
        const normalized = editor.getMarkdown();
        trailing = !source.endsWith('\n') && normalized === source + '\n';
        if (normalized !== source && !trailing) return fallback('为避免改写现有 Markdown 格式，已保留源码编辑；可点击「预览」查看效果。');
        synced = source;
        workspace.dataset.rich = 'ready'; notice.textContent = ''; setControls(false);
        document.body.classList.add('minxi-rich-active');
      } catch (error) { console.error('Muya startup failed', error); fallback('所见即写组件启动失败，已保留源码编辑。'); }
    }
    field.addEventListener('input', () => {
      if (!fromEditor && workspace.dataset.mode === 'preview' && workspace.dataset.rich === 'ready') start();
    });
    return {
      finish: sync,
      isActive: () => false,
      updateMode() {
        if (workspace.dataset.mode === 'preview') start();
        else { setControls(true); delete workspace.dataset.rich; notice.textContent = ''; document.body.classList.remove('minxi-rich-active'); }
      }
    };
  };
})();
