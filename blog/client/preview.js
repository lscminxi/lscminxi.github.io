import { Marked } from 'marked';
import katex from 'katex';
import markedKatex from 'marked-katex-extension';
import DOMPurify from 'dompurify';
import foldContainers from '../lib/fold-containers.cjs';
import plotExtensions from '../lib/plots.cjs';
import options from '../lib/math-options.cjs';
import preprocessInlineMath from '../lib/inline-math.cjs';
// 函数图像交互（拖动/缩放/坐标读数）。注意：预览 iframe 本身仍然零脚本
// （sandbox 不带 allow-scripts，绝不能加），交互是由后台父页面把监听器
// 挂到 iframe 的文档上完成的，见下面的 enhance()。
import './plot.js';

const markdown = new Marked({ gfm: true, breaks: true }, markedKatex(options), foldContainers(), plotExtensions());
const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

// 增量更新时图块的「源码签名」：交互层（工具栏/读数/缩放状态）会改动 figure
// 内部 DOM，不能拿 outerHTML 直接比。用 WeakMap 在增强前记下每个 figure 的
// 原始签名，源码没变就整块保留，连拖到一半的点位、缩放范围都不会被刷新掉。
// The iframe is a separate document: safely copy only a validated custom accent.
const previewAccent = () => {
  const value = document.documentElement.style.getPropertyValue('--accent').trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '';
};
const syncPreviewAccent = (doc) => {
  if (!doc?.documentElement) return;
  const accent = previewAccent();
  if (accent) doc.documentElement.style.setProperty('--accent', accent);
  else doc.documentElement.style.removeProperty('--accent');
};
const figureSignatures = new WeakMap();
const figureSignature = (figure) => {
  const clone = figure.cloneNode(true);
  [...clone.attributes]
    .filter((attr) => attr.name.startsWith('data-view-'))
    .forEach((attr) => clone.removeAttribute(attr.name));
  clone.querySelectorAll('[data-preview-viewbox]')
    .forEach((node) => node.removeAttribute('data-preview-viewbox'));
  return clone.outerHTML;
};
const registerFigureSignatures = (root) => {
  root.querySelectorAll('.md-plot, .md-graph').forEach((figure) => {
    if (!figureSignatures.has(figure)) {
      try { figureSignatures.set(figure, figureSignature(figure)); } catch { /* 忽略 */ }
    }
  });
};

window.MinxiPreview = {
  // 把 Markdown 渲染成可插入的 DOM 片段（document 全页与 patch 增量共用）。
  buildFragment({ body = '', openFolds = [], plotViews = [], graphViews = [] } = {}) {
    const originalBody = body;
    // 预处理跨行 inline math，避免矩阵等多行公式前后有字符时渲染失败
    body = preprocessInlineMath(body);
    // Sanitize before inserting. The sandboxed iframe also blocks scripts, forms
    // and all active content. Same-origin is allowed only for local CSS/fonts;
    // NEVER add allow-scripts to the iframe sandbox.
    const fragment = DOMPurify.sanitize(markdown.parse(body), {
      RETURN_DOM_FRAGMENT: true,
      ADD_TAGS: ['annotation'], FORBID_TAGS: ['style', 'iframe', 'form', 'input'],
      FORBID_ATTR: ['id', 'name'],
    });
    // 给每个块标上它在 Markdown 源码里的起止行号，供后台编辑器做「源码行 ↔
    // 预览块」的块级滚动同步：普通块、折叠框（展开时含内部块）、函数图与
    // 关系图都按块内行位置比例映射到渲染高度，滚动时缓慢下移对齐。
    try {
      // 按 token 标注行号有两个坑，都不能靠「第几个 token 对第几个元素」硬对：
      // 1) 有些 token 不产生 DOM（被净化掉的 HTML、注释），占下标会让后面全错位；
      // 2) 链接定义会被 lexer 整段吞掉、不出现在任何 token.raw 里，靠累加
      //    raw 的行数会少算。所以：行号 = 在原文里顺序定位 token.raw 出现
      //    位置数出来的行；每个 token 实际产出了几个顶层元素，就标几个。
      const producedCountCache = new Map();
      const producedCount = (token) => {
        const raw = token.raw || '';
        if (producedCountCache.has(raw)) return producedCountCache.get(raw);
        let count = 1;
        try {
          const sub = DOMPurify.sanitize(markdown.parse(raw), {
            RETURN_DOM_FRAGMENT: true,
            ADD_TAGS: ['annotation'],
            FORBID_TAGS: ['style', 'iframe', 'form', 'input'],
            FORBID_ATTR: ['id', 'name'],
          });
          count = (sub.children ? [...sub.children] : [...sub.childNodes].filter((node) => node.nodeType === 1)).length;
        } catch { /* 退回按 1 个元素标 */ }
        if (producedCountCache.size > 400) producedCountCache.clear();
        producedCountCache.set(raw, count);
        return count;
      };
      const stampTokenBlocks = (elements, tokens, sourceText, firstLine) => {
        let index = 0;
        let cursor = 0;
        let cursorLine = firstLine;
        for (const token of tokens) {
          const raw = token.raw || '';
          if (!raw) continue;
          const at = sourceText.indexOf(raw, cursor);
          const startLine = at >= 0
            ? firstLine + ((sourceText.slice(0, at).match(/\n/g) || []).length)
            : cursorLine;
          if (at >= 0) { cursor = at + raw.length; cursorLine = startLine + ((raw.match(/\n/g) || []).length); }
          if (token.type === 'space' || token.type === 'def') continue;
          const occupied = Math.max(1, raw.split('\n').length - (raw.endsWith('\n') ? 1 : 0));
          const count = producedCount(token);
          for (let k = 0; k < count; k += 1) {
            const el = elements[index];
            index += 1;
            if (!el) break;
            el.dataset.sourceLine = String(startLine);
            el.dataset.sourceEndLine = String(startLine + occupied);
            if (k === 0 && token.type === 'foldContainer' && Array.isArray(token.tokens)) {
              const bodyEl = el.querySelector(':scope > .fold-box-body');
              if (bodyEl) stampTokenBlocks([...bodyEl.children], token.tokens, raw, startLine);
            }
          }
        }
      };
      // Normalization can change line numbers. Do not offer block editing with
      // potentially incorrect offsets; the inline editor falls back to the whole source.
      if (body === originalBody) stampTokenBlocks([...fragment.children], markdown.lexer(body), body, 1);
    } catch { /* 行号只是同步辅助，标不上不影响预览本身 */ }
    // Native <details> remains clickable in the script-free iframe. Give each
    // fold a stable key so the editor can preserve its state across live updates.
    const opened = new Set(openFolds);
    const occurrences = new Map();
    fragment.querySelectorAll('details.fold-box').forEach((fold) => {
      const label = fold.querySelector(':scope > summary')?.textContent || '';
      const identity = JSON.stringify([fold.className, label]);
      const occurrence = occurrences.get(identity) || 0;
      occurrences.set(identity, occurrence + 1);
      const key = JSON.stringify([identity, occurrence]);
      fold.dataset.previewFoldKey = key;
      if (opened.has(key)) fold.open = true;
    });
    // 把上次预览里每张函数图的视图（范围 + 坐标/交点开关）写回去，
    // 使实时重渲染后平移/缩放状态不丢失；第几张图对第几个视图，按出现顺序。
    fragment.querySelectorAll('.md-plot').forEach((figure, index) => {
      const view = plotViews[index];
      if (!view) return;
      const set = (name, value) => { if (value !== undefined && value !== null && value !== '') figure.setAttribute(name, String(value)); };
      set('data-view-x-min', view.xMin); set('data-view-x-max', view.xMax);
      set('data-view-y-min', view.yMin); set('data-view-y-max', view.yMax);
      set('data-view-coords', view.coords); set('data-view-intersections', view.intersections);
    });
    fragment.querySelectorAll('.md-graph > svg, .md-graph svg').forEach((svg, index) => {
      if (graphViews[index]) svg.setAttribute('data-preview-viewbox', graphViews[index]);
    });
    // 后台预览专属：图节点可拖动调整，松手后由父页面把坐标写回源码。
    // 这里只打标记，正式文章页没有 data-graph-editable，读者侧不会开启调整。
    fragment.querySelectorAll('.md-graph').forEach((figure, index) => {
      figure.setAttribute('data-graph-editable', 'true');
      figure.setAttribute('data-graph-index', String(index));
    });
    return fragment;
  },
  document({ title = '', description = '', body = '', openFolds = [], plotViews = [], graphViews = [] }) {
    const fragment = window.MinxiPreview.buildFragment({ body, openFolds, plotViews, graphViews });
    const wrapper = document.createElement('div');
    wrapper.append(fragment);
    const content = wrapper.innerHTML;
    // 预览跟随后台当前主题（深/浅），网格等主题变量随之切换，与正式页一致。
    const themeAttr = document.documentElement?.dataset?.theme === 'light' ? ' data-theme="light"' : '';
    const accent = previewAccent();
    const accentAttr = accent ? ` style="--accent:${accent}"` : '';
    return `<!doctype html><html lang="zh-CN"${themeAttr}${accentAttr}><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src https: data:;">
      <base href="${escape(location.origin)}/">
      <link rel="stylesheet" href="/css/main.css?v=editor-focus-2">
      <link rel="stylesheet" href="/vendor/katex/katex.min.css">
      <style>html,body{background:transparent}body{padding:24px;overflow-wrap:anywhere}h1{font-size:33px;line-height:1.55;margin:0 0 12px}.article-content{font-size:16px!important;line-height:2;min-width:0}.article-description{margin-bottom:24px}.preview-empty{color:var(--muted)}.inline-md-edit{display:block;box-sizing:border-box;width:100%;min-height:2em;resize:vertical;margin:0 0 1em;padding:4px 8px;border:1px solid color-mix(in srgb,var(--accent) 50%,transparent);border-radius:var(--card-radius,8px);background:color-mix(in srgb,var(--panel) 92%,transparent);color:var(--text);font:inherit;line-height:1.8;outline:2px solid transparent;white-space:pre-wrap}.inline-md-edit:focus{outline-color:color-mix(in srgb,var(--accent) 45%,transparent)}.inline-md-edit[data-kind=h1],.inline-md-edit[data-kind=h2]{font-size:1.5em;font-weight:700;line-height:1.5}.inline-md-edit[data-kind=h3]{font-size:1.2em;font-weight:700}.inline-md-edit[data-kind=pre]{font-family:var(--mono);font-size:.9em}html.inline-writing .article-content{min-height:10em}html.inline-writing .article-content > [data-source-line]{cursor:text}</style>
      <title>文章预览</title></head><body>
      <h1${title ? '' : ' hidden'}>${escape(title)}</h1>
      <p class="article-description">${escape(description)}</p>
      <div class="article-content">${content || '<p class="preview-empty">在左侧输入正文，即可看到预览。</p>'}</div>
      </body></html>`;
  },
  // 增量更新（照参考编辑器 React 协调的思路）：不重灌整个 iframe 文档，
  // 只按顶层块逐块比对——没变的块原样保留 DOM 节点，变了的块只换它自己
  // 的内容，图块源码没变时整块保留（含交互状态）。这样编辑时预览不闪、
  // 不重载样式与公式字体、滚动位置也天然保留。
  patch(doc, { title = '', description = '', body = '', openFolds = [], plotViews = [], graphViews = [] } = {}) {
    syncPreviewAccent(doc);
    const content = doc?.querySelector?.('.article-content');
    if (!doc || !content) return false;
    const heading = doc.querySelector('h1');
    if (heading) {
      if (heading.textContent !== title) heading.textContent = title;
      heading.hidden = !title;
    }
    const desc = doc.querySelector('.article-description');
    if (desc && desc.textContent !== description) desc.textContent = description;
    const fragment = window.MinxiPreview.buildFragment({ body, openFolds, plotViews, graphViews });
    const fresh = [...fragment.children].map((node) => doc.importNode(node, true));
    if (!fresh.length) {
      if (!content.querySelector('.preview-empty') || content.children.length !== 1) {
        content.innerHTML = '<p class="preview-empty">在左侧输入正文，即可看到预览。</p>';
      }
      return true;
    }
    const morphBlock = (oldEl, newEl) => {
      for (const attr of [...oldEl.attributes]) {
        if (!newEl.hasAttribute(attr.name)) oldEl.removeAttribute(attr.name);
      }
      for (const attr of newEl.attributes) oldEl.setAttribute(attr.name, attr.value);
      if (oldEl.innerHTML !== newEl.innerHTML) oldEl.innerHTML = newEl.innerHTML;
    };
    const live = [...content.children];
    const count = Math.max(live.length, fresh.length);
    for (let i = 0; i < count; i++) {
      const oldEl = live[i];
      const newEl = fresh[i];
      if (!oldEl && newEl) { content.append(newEl); continue; }
      if (oldEl && !newEl) { oldEl.remove(); continue; }
      const isFigure = (el) => el.classList?.contains('md-plot') || el.classList?.contains('md-graph');
      if (isFigure(oldEl) || isFigure(newEl)) {
        // 图块：源码签名一致就整块保留（交互状态不丢），否则只换这张图。
        if (isFigure(oldEl) && isFigure(newEl)
          && figureSignatures.has(oldEl)
          && figureSignatures.get(oldEl) === figureSignature(newEl)) continue;
        oldEl.replaceWith(newEl);
        continue;
      }
      if (oldEl.tagName !== newEl.tagName) { oldEl.replaceWith(newEl); continue; }
      if (oldEl.outerHTML !== newEl.outerHTML) morphBlock(oldEl, newEl);
    }
    return true;
  },
  // 由后台父页面在预览 iframe 每次加载后调用：iframe 内部不执行任何脚本，
  // 拖动/缩放/读数的监听器全部由父页面挂到 iframe 文档上（同源才可访问）。
  enhance(root) {
    if (!root) return;
    syncPreviewAccent(root.nodeType === 9 ? root : root.ownerDocument);
    registerFigureSignatures(root);
    window.MinxiPlots?.initPlots(root);
  },
  // 后台 LaTeX 符号选择器用：只渲染内置符号目录里的单个公式片段。
  renderLatex(tex) {
    try {
      return katex.renderToString(String(tex || ''), { throwOnError: false, displayMode: false });
    } catch {
      return '';
    }
  },
};

// Accent changes do not rebuild the sandbox or lose scroll and expanded folds.
if (typeof MutationObserver !== 'undefined') {
  new MutationObserver(() => {
    for (const frame of document.querySelectorAll('#post-preview, #public-post-preview')) {
      try { syncPreviewAccent(frame.contentDocument); } catch { /* frame not ready */ }
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
}

// The textarea remains the sole source of truth. Only the active rendered block
// is temporarily replaced with its Markdown; leaving it restores the preview.
window.MinxiInlineEditor = function ({ workspace, field, frame, addButton, onFinish }) {
  let active = null;
  const enabled = () => workspace.dataset.mode === 'preview';
  function finish() {
    if (!active) return;
    const current = active; active = null;
    if (current.original) current.editor.replaceWith(current.original); else current.editor.remove();
    field.setSelectionRange(current.start + current.editor.selectionStart, current.start + current.editor.selectionEnd);
    // The editor's normal input handlers schedule rendering and persistence.
    field.dispatchEvent(new Event('input', { bubbles: true }));
    onFinish?.();
  }
  // Map the visible text before a pointer to the nearest matching Markdown
  // characters. If a renderer has changed the text, keep the safe end position.
  function pointerOffset(doc, element, event, markdown) {
    if (!event || !event.detail || !element) return markdown.length;
    try {
      let node, offset;
      const position = doc.caretPositionFromPoint?.(event.clientX, event.clientY);
      if (position) { node = position.offsetNode; offset = position.offset; }
      else { const range = doc.caretRangeFromPoint?.(event.clientX, event.clientY); node = range?.startContainer; offset = range?.startOffset; }
      if (!node || !element.contains(node)) return markdown.length;
      const prefix = doc.createRange(); prefix.selectNodeContents(element); prefix.setEnd(node, offset);
      const visible = prefix.toString();
      if (!visible) return 0;
      let cursor = 0;
      for (const char of visible) {
        const found = markdown.indexOf(char, cursor);
        if (found < 0) return markdown.length;
        cursor = found + char.length;
      }
      return cursor;
    } catch { return markdown.length; }
  }
  function begin(element, append = false, event = null) {
    if (!enabled() || active) return;
    const doc = frame.contentDocument;
    const content = doc?.querySelector('.article-content');
    if (!content) return;
    let start = field.value.length, end = start;
    if (!append) {
      const block = element?.closest?.('[data-source-line]');
      const top = block && [...content.children].find(node => node === block || node.contains(block));
      const line = Number(top?.dataset.sourceLine), endLine = Number(top?.dataset.sourceEndLine);
      if (!top || !Number.isInteger(line) || !Number.isInteger(endLine) || line < 1 || endLine <= line) {
        // Unknown mappings (including normalized multiline math): edit the full
        // source rather than risk modifying the wrong block.
        start = 0; end = field.value.length; element = content.firstElementChild;
      } else {
        const starts = [0];
        for (let i = 0; i < field.value.length; i++) if (field.value[i] === '\n') starts.push(i + 1);
        if (line > starts.length) return;
        start = starts[line - 1]; end = starts[endLine - 1] ?? field.value.length; element = top;
      }
    }
    if (end > start && field.value[end - 1] === '\n') end--;
    const prefix = append && field.value ? (field.value.endsWith('\n\n') ? '' : field.value.endsWith('\n') ? '\n' : '\n\n') : '';
    const base = start;
    const editor = doc.createElement('textarea');
    editor.className = 'inline-md-edit'; editor.setAttribute('aria-label', '编辑 Markdown 块');
    editor.spellcheck = false; editor.value = field.value.slice(start, end);
    editor.dataset.kind = (element?.tagName || 'p').toLowerCase();
    const caret = pointerOffset(doc, element, event, editor.value);
    if (append) content.append(editor); else if (element) element.replaceWith(editor); else content.append(editor);
    active = { editor, original: append ? null : element, start, end, base, prefix, snapshot: field.value, renderedSource: field.value };
    const resize = () => { editor.style.height = 'auto'; editor.style.height = Math.max(32, editor.scrollHeight) + 'px'; };
    editor.addEventListener('input', () => {
      if (!active || active.editor !== editor) return;
      if (field.value !== active.snapshot) { finish(); return; }
      const insertion = editor.value ? active.prefix + editor.value : '';
      field.value = field.value.slice(0, active.base) + insertion + field.value.slice(active.end);
      active.start = active.base + (editor.value ? active.prefix.length : 0);
      active.end = active.base + insertion.length; active.snapshot = field.value;
      field.setSelectionRange(active.start + editor.selectionStart, active.start + editor.selectionEnd);
      resize(); field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    editor.addEventListener('blur', finish);
    editor.addEventListener('keydown', (event) => {
      if (event.isComposing || event.keyCode === 229) return;
      const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey;
      const marker = shortcut && !event.shiftKey && ({ b: '**', i: '*', '`': '`' })[event.key.toLowerCase()];
      if (marker && !['pre', 'figure'].includes(editor.dataset.kind)) {
        event.preventDefault();
        const start = editor.selectionStart, end = editor.selectionEnd;
        const selected = editor.value.slice(start, end);
        editor.setRangeText(marker + selected + marker, start, end, 'end');
        editor.setSelectionRange(start + marker.length, start + marker.length + selected.length);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      // Continue a non-empty Markdown list item, without affecting code blocks,
      // selections, soft breaks, or IME composition.
      if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && ['ul', 'ol'].includes(editor.dataset.kind) && !/^\s*(?:`{3,}|~{3,})/m.test(editor.value) && editor.selectionStart === editor.selectionEnd) {
        const pos = editor.selectionStart;
        const lineStart = editor.value.lastIndexOf('\n', pos - 1) + 1;
        const lineEnd = editor.value.indexOf('\n', pos);
        const line = editor.value.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
        const match = /^(\s*)([-+*]|\d+[.)])\s+(\[[ xX]\]\s+)?(.*)$/.exec(line);
        if (match && match[4].trim() && pos === lineStart + line.length) {
          event.preventDefault();
          const bullet = /^\d/.test(match[2]) ? String(Number.parseInt(match[2], 10) + 1) + match[2].slice(-1) : match[2];
          editor.setRangeText('\n' + match[1] + bullet + ' ' + (match[3] ? '[ ] ' : ''), pos, pos, 'end');
          editor.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
      }
      if (event.key === 'Escape') { event.preventDefault(); editor.blur(); }
      else if (event.key === 'ArrowUp' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
        event.preventDefault(); finish();
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true, cancelable: true }));
      }
    });
    resize(); editor.focus(); editor.setSelectionRange(caret, caret);
  }
  function attach() {
    const doc = frame.contentDocument; if (!doc || doc.__minxiInlineAttached) return;
    doc.__minxiInlineAttached = true;
    doc.documentElement.classList.toggle('inline-writing', enabled());
    // Switch blocks on the first click, even though finishing an edit can
    // synchronously replace the rendered nodes before the browser's click.
    doc.addEventListener('mousedown', (event) => {
      if (!enabled() || !active || event.button !== 0 || active.editor.contains(event.target)) return;
      const content = doc.querySelector('.article-content');
      if (!content?.contains(event.target) || (!event.shiftKey && event.target.closest('button, input, select, a, summary, .md-plot, .md-graph'))) return;
      const marked = event.target.closest('[data-source-line]');
      const top = marked && [...content.children].find(node => node === marked || node.contains(marked));
      if (!top) return; // unmapped content retains the normal safe fallback
      let line = Number(top.dataset.sourceLine);
      if (!Number.isInteger(line) || line < 1) return;
      const previousLine = active.renderedSource.slice(0, active.base).split('\n').length;
      if (line > previousLine) line += field.value.split('\n').length - active.renderedSource.split('\n').length;
      event.preventDefault();
      finish();
      const updated = [...(doc.querySelector('.article-content')?.children || [])].find(node => Number(node.dataset.sourceLine) === line);
      if (updated) begin(updated, false, event);
    }, true);
    doc.addEventListener('click', (event) => {
      if (!enabled() || active || event.defaultPrevented) return;
      const content = doc.querySelector('.article-content');
      if (!content || !content.contains(event.target)) return;
      if (!event.shiftKey && event.target.closest('button, input, select, a, summary, .md-plot, .md-graph')) return;
      if (event.target === content || event.target.closest('.preview-empty')) begin(null, true);
      else begin(event.target, false, event);
    });
  }
  frame.addEventListener('load', attach); attach();
  addButton?.addEventListener('click', () => { if (active) { active.editor.blur(); setTimeout(() => begin(null, true), 0); } else begin(null, true); });
  return { isActive: () => !!active, finish, updateMode() {
    if (!enabled()) finish();
    frame.contentDocument?.documentElement.classList.toggle('inline-writing', enabled());
  } };
};
