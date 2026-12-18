'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const blog = path.join(root, 'blog');
const build = spawnSync('npm', ['run', 'build'], { cwd: blog, stdio: 'inherit', shell: process.platform === 'win32' });
if (build.status !== 0) process.exit(build.status || 1);
const localAssets = spawnSync('node', ['tools/build-desktop-assets.mjs'], { cwd: blog, stdio: 'inherit' });
if (localAssets.status !== 0) process.exit(localAssets.status || 1);
const { JSDOM } = require(path.join(blog, 'node_modules', 'jsdom'));
const doc = new JSDOM(fs.readFileSync(path.join(blog, 'public/editor/index.html'), 'utf8')).window.document;
const editor = doc.querySelector('.editor-page');
if (!editor) throw new Error('未找到公开编辑器页面');
editor.querySelector('.public-editor-local-note').textContent = '离线编辑 · 内容保存在本机；请使用“保存文件”写入 Markdown。外部图片不会加载。';
editor.querySelector('.public-editor-meta').hidden = true;
editor.querySelector('[data-editor-toggle-preview]').insertAdjacentHTML('beforebegin', '<button class="btn ghost small" type="button" data-editor-mode="preview" aria-pressed="false" title="使用 MarkText 的一体化 Markdown 编辑器">所见即写</button>');
editor.insertAdjacentHTML('afterbegin', '<div class="desktop-rich-bar" aria-label="所见即写操作"><button class="btn ghost small" type="button" id="desktop-rich-exit">退出所见即写</button><button class="btn ghost small" type="button" id="desktop-rich-preview">预览</button><button class="btn primary small" type="button" id="desktop-rich-save">保存文件</button><span>Esc 退出 · Ctrl+S 保存</span></div>');
editor.querySelector('.editor-inline-hint').textContent = '所见即写使用 MarkText 编辑内核；点击预览可查看文章，再次点击返回编辑。不兼容内容将保留源码编辑。';
editor.querySelector('.public-editor-actions').insertAdjacentHTML('afterbegin', '<button class="btn primary small" id="desktop-open" type="button">打开文件</button><button class="btn primary small" id="desktop-save" type="button">保存文件</button><button class="btn ghost small" id="desktop-save-as" type="button">另存为</button><span id="desktop-file-name"></span><span id="desktop-status" role="status"></span>');
editor.querySelector('#editor-download-md').hidden = true;
editor.querySelector('#editor-clear-local').hidden = true;
const out = path.join(__dirname, 'ui');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const [source, target] of [
  ['css/main.css', 'css/main.css'], ['admin/preview.js', 'admin/preview.js'],
  ['js/editor.js', 'js/editor.js'],
  ['js/solution-format.js', 'js/solution-format.js'], ['vendor/katex', 'vendor/katex'],
]) {
  const dest = path.join(out, target); fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(path.join(blog, 'public', source), dest, { recursive: true });
}
for (const item of ['js/latex-catalog.js', 'js/rich-editor.js', 'vendor/muya']) {
  const dest = path.join(out, item); fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(path.join(__dirname, 'generated', item), dest, { recursive: true });
}
fs.copyFileSync(path.join(__dirname, 'desktop.js'), path.join(out, 'desktop.js'));
fs.copyFileSync(path.join(__dirname, 'appearance.js'), path.join(out, 'appearance.js'));
const html = `<!doctype html><html lang="zh-CN" style="--card-opacity:1;--card-blur:0px;--card-radius:9px"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; frame-src 'self' about:; connect-src 'none'; object-src 'none'; base-uri 'self'"><title>铭汐 Markdown 编辑器</title><link rel="stylesheet" href="/css/main.css"><link rel="stylesheet" href="/vendor/katex/katex.min.css"><link rel="stylesheet" href="/desktop.css"><link rel="stylesheet" href="/vendor/muya/core.css"><script defer src="/vendor/muya/core.js"></script><script defer src="/js/rich-editor.js"></script><script defer src="/admin/preview.js"></script><script defer src="/js/latex-catalog.js"></script><script defer src="/js/editor.js"></script><script defer src="/js/solution-format.js"></script><script defer src="/desktop.js"></script><script defer src="/appearance.js"></script></head><body><main class="site-main"><h1>铭汐 Markdown 编辑器</h1><details class="desktop-settings"><summary>外观与壁纸</summary><div class="desktop-settings-grid"><label>卡片透明度 <input id="desktop-look-transparency" type="range" min="0" max="90"></label><label>卡片毛玻璃 <input id="desktop-look-blur" type="range" min="0" max="20"></label><label>卡片圆角 <input id="desktop-look-radius" type="range" min="0" max="32"></label><label>强调色 <input id="desktop-look-accent" type="color" value="#f2a9d0"></label><label class="btn ghost small">导入壁纸<input id="desktop-wallpaper" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label><button class="btn ghost small" type="button" id="desktop-wallpaper-remove">移除壁纸</button><button class="btn ghost small" type="button" id="desktop-look-reset">恢复默认外观</button></div><p id="desktop-look-values"></p><p id="desktop-look-status" role="status"></p></details>${editor.outerHTML}</main></body></html>`;
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, 'desktop.css'), `
body { background-size: cover; background-position: center; background-attachment: fixed; }
.site-main { max-width:1500px; margin:auto; padding:18px 24px; }
.public-editor-actions { flex-wrap:wrap; gap:8px; }
#desktop-file-name,#desktop-status { font-size:12px; color:var(--muted); }
.editor-page,.desktop-settings { margin-top:16px; padding:16px; border:1px solid var(--line); border-radius:var(--card-radius); background:color-mix(in srgb,var(--panel) calc(var(--card-opacity) * 100%),transparent); backdrop-filter:blur(var(--card-blur)); }
.desktop-settings summary { cursor:pointer; color:var(--accent); }
.desktop-settings-grid { display:flex; align-items:center; gap:12px; flex-wrap:wrap; padding-top:12px; }
.desktop-settings-grid label { display:flex; align-items:center; gap:8px; }
#desktop-look-values,#desktop-look-status { font-size:12px; color:var(--muted); }
body.zen-editing .desktop-settings, body.desktop-rich-focus .desktop-settings, body.desktop-rich-focus .site-main > h1 { display:none; }
.desktop-rich-bar { display:none; gap:8px; align-items:center; margin-bottom:10px; }
body.desktop-rich-focus .desktop-rich-bar { display:flex; }
.desktop-rich-bar span { color:var(--muted); font-size:12px; }
body.desktop-rich-focus .editor-page :is(.body-tools,.editor-guide,.public-editor-actions,.public-editor-local-note,.public-editor-meta,.body-head > .field,.editor-inline-hint,.editor-scroll-hint,#public-preview-status,#public-editor-stats,.zen-exit) { display:none; }
body.desktop-rich-focus .writing-workspace { height:calc(100vh - 125px); min-height:320px; }
.minxi-fold-editor { --editor-bg-color:var(--panel); --editor-color:var(--text); --editor-color-80:var(--text); --editor-color-50:var(--muted); --editor-color-30:var(--dim); --editor-color-10:var(--line); --editor-color-04:var(--panel-raised); --theme-color:var(--accent); --highlight-color:var(--accent); --selection-color:color-mix(in srgb,var(--accent) 35%,transparent); --code-block-bg-color:var(--panel-raised); --table-border-color:var(--line); display:none; overflow:auto; min-height:0; height:100%; padding:20px; border:1px solid var(--line); border-radius:var(--card-radius,9px); background:var(--panel); }
.writing-workspace[data-mode="preview"][data-rich="fold"] :is(#public-f-body,#public-post-preview) { display:none; }
.writing-workspace[data-mode="preview"][data-rich="fold"] .minxi-fold-editor { display:block; }
.minxi-rich-fold { --fold-color:#8ebcff; border:1px solid var(--line); border-left:4px solid var(--fold-color); border-radius:8px; margin:12px 0; }
.minxi-rich-fold--success { --fold-color:#5ce0a0; } .minxi-rich-fold--warning { --fold-color:#f2c66d; } .minxi-rich-fold--error { --fold-color:#f28c8c; }
.minxi-rich-fold > summary { cursor:pointer; padding:10px 14px; color:var(--fold-color); font-weight:600; }
.minxi-rich-fold-body { padding:4px 14px 12px; }
.minxi-fold-segment .mu-container { padding:8px 12px; }
.minxi-fold-source { width:100%; min-height:100px; resize:vertical; color:var(--text); background:var(--panel); border:1px solid var(--line); border-radius:6px; padding:10px; font-family:var(--mono); box-sizing:border-box; }
.writing-workspace .code-area, #public-post-preview { border-radius:var(--card-radius); background:color-mix(in srgb,var(--panel) calc(var(--card-opacity) * 100%),transparent); backdrop-filter:blur(var(--card-blur)); }
`);
console.log('✓ 已从网站编辑器生成离线桌面界面');
