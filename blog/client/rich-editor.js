// The textarea stays authoritative. Unsafe/custom Markdown remains source-only.
(() => {
  'use strict';
  const unsupported = /^(?:\s*:::[^\n]*|\s*`{3,}\s*(?:plot|graph|grap|mermaid|reader)\b|\s*~{3,}\s*(?:plot|graph|grap|mermaid|reader)\b|\s*<!--)/im;
  window.MinxiRichEditor = ({ workspace, field }) => {
    let editor = null, host = null, fromEditor = false, trailing = false, synced = '';
    let foldHost = null, foldParts = [], foldEditors = [], foldSource = null;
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
    // Keep the original delimiters and whitespace outside each editable Markdown
    // segment. Unbalanced/unknown directives never pass through the rich editor.
    function parseFolds(source) {
      const root = [], stack = [{ children: root }];
      let fence = null, found = false;
      for (const line of source.match(/[^\n]*\n|[^\n]+$/g) || []) {
        const plain = line.replace(/\n$/, '');
        const list = stack[stack.length - 1].children;
        if (fence) {
          list.push({ text: line });
          const end = /^ {0,3}(`+|~+)[ \t]*$/.exec(plain);
          if (end && end[1][0] === fence[0] && end[1].length >= fence.length) fence = null;
          continue;
        }
        const code = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(plain);
        if (code && (code[1][0] !== '`' || !code[2].includes('`'))) { fence = code[1]; list.push({ text: line }); continue; }
        const open = /^ {0,3}:::(?:(info|success)\[([^\]\n]*)\]|(warning|error)(?:\[([^\]\n]*)\])?)[ \t]*$/.exec(plain);
        if (open) {
          const kind = open[1] || open[3];
          const node = { open: line, close: '', kind, title: (open[2] || open[4] || '').trim() || ({ info: '提示', success: '成功', warning: '警告', error: '错误' })[kind], children: [] };
          list.push(node); stack.push(node); found = true; continue;
        }
        if (/^ {0,3}:::[ \t]*$/.test(plain)) {
          if (stack.length === 1) return null;
          stack.pop().close = line; continue;
        }
        if (/^\s*:::/.test(plain)) return null;
        list.push({ text: line });
      }
      return found && stack.length === 1 ? root : null;
    }
    function clearFolds() {
      for (const part of foldEditors) { try { part.editor.destroy(); } catch { /* Discard a broken instance. */ } }
      foldEditors = []; foldParts = []; foldSource = null;
      foldHost?.remove(); foldHost = null;
    }
    function foldSync() {
      if (workspace.dataset.mode !== 'preview' || !foldHost || field.value !== synced) return;
      try {
        for (const part of foldEditors) {
          let value = part.editor.getMarkdown();
          if (part.trailing && value.endsWith('\n')) value = value.slice(0, -1);
          part.text = part.prefix + value + part.suffix;
        }
        const markdown = foldParts.map(part => part.text).join('');
        if (markdown === field.value) return;
        fromEditor = true; field.value = markdown; synced = markdown; foldSource = markdown;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      } catch { fallback('折叠框编辑发生错误，已保留最后同步的源码。'); }
      finally { fromEditor = false; }
    }
    function buildFolds(tree, source) {
      clearFolds();
      foldHost = document.createElement('div'); foldHost.className = 'minxi-fold-editor';
      foldHost.setAttribute('aria-label', '含折叠框的所见即写编辑区'); workspace.append(foldHost);
      function raw(text) { const part = { text }; foldParts.push(part); return part; }
      function segment(parent, text, allowEmpty = false) {
        if (!text && !allowEmpty) return;
        const part = raw(text);
        if (!text.trim() && !allowEmpty) return;
        const wrap = document.createElement('div'); wrap.className = 'minxi-fold-segment'; parent.append(wrap);
        const prefix = (text.match(/^(?:[ \t]*\n)*/) || [''])[0];
        const suffix = (text.slice(prefix.length).match(/(?:\n[ \t]*)*$/) || [''])[0];
        const content = text.slice(prefix.length, text.length - suffix.length);
        // A source-only segment stays editable without altering its formatting.
        const sourceEdit = () => {
          const input = document.createElement('textarea'); input.className = 'minxi-fold-source';
          input.setAttribute('aria-label', 'Markdown 源码片段'); input.placeholder = '在这里输入折叠框内容'; input.value = part.text;
          input.addEventListener('input', () => { part.text = input.value; foldSync(); }); wrap.replaceChildren(input);
        };
        if (!content || unsupported.test(content)) return sourceEdit();
        try {
          const target = document.createElement('div'); wrap.append(target);
          const instance = new window.MinxiMuyaCore.Muya(target, { markdown: content, math: true, frontMatter: true, disableHtml: true, spellcheckEnabled: false });
          if (window.MinxiMuyaCore.zh) instance.locale(window.MinxiMuyaCore.zh);
          instance.init();
          const normalized = instance.getMarkdown();
          const extra = !content.endsWith('\n') && normalized === content + '\n';
          if (normalized !== content && !extra) { try { instance.destroy(); } catch {} return sourceEdit(); }
          Object.assign(part, { editor: instance, prefix, suffix, trailing: extra }); foldEditors.push(part);
          instance.domNode.addEventListener('input', () => document.dispatchEvent(new Event('minxi:rich-input-pending')));
          instance.on('json-change', foldSync);
        } catch { sourceEdit(); }
      }
      function render(parent, nodes) {
        let text = '';
        for (const node of nodes) {
          if ('text' in node) { text += node.text; continue; }
          segment(parent, text); text = ''; raw(node.open);
          const details = document.createElement('details'); details.className = 'minxi-rich-fold minxi-rich-fold--' + node.kind; details.open = true;
          const summary = document.createElement('summary'); summary.textContent = node.title; details.append(summary);
          const body = document.createElement('div'); body.className = 'minxi-rich-fold-body'; details.append(body); parent.append(details);
          render(body, node.children); raw(node.close);
        }
        segment(parent, text, parent.classList.contains('minxi-rich-fold-body') && !nodes.some(node => 'open' in node));
      }
      render(foldHost, tree);
      foldSource = source; synced = source;
    }
    function sync() {
      if (workspace.dataset.mode !== 'preview') return;
      if (foldHost && workspace.dataset.rich === 'fold') return foldSync();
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
      const folds = parseFolds(source);
      if (folds) {
        try {
          if (!foldHost || foldSource !== source) buildFolds(folds, source);
          workspace.dataset.rich = 'fold'; notice.textContent = ''; setControls(false);
          document.body.classList.add('minxi-rich-active'); return;
        } catch (error) { console.error('Fold editor failed', error); clearFolds(); return fallback('折叠框编辑组件启动失败，已保留源码编辑。'); }
      }
      if (foldHost) clearFolds();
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
      if (!fromEditor && workspace.dataset.mode === 'preview' && (workspace.dataset.rich === 'ready' || workspace.dataset.rich === 'fold')) start();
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
