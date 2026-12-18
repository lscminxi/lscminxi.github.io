import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url);
const Hexo = require('hexo');
const hexo = new Hexo(process.cwd(), { silent: true });
let dom;
let preview;
before(async () => {
  await hexo.init();
  dom = new JSDOM('<!doctype html><html></html>', { url: 'https://preview.example/admin/', runScripts: 'outside-only' });
  dom.window.eval(await readFile('source/admin/preview.js', 'utf8'));
  preview = (body) => new JSDOM(dom.window.MinxiPreview.document({ body, title: '<script>bad()</script>' })).window.document;
});
after(async () => { dom.window.close(); await hexo.exit(); });
const render = (text) => hexo.render.renderSync({ text, engine: 'md' });

test('inline/display math survives Markdown and matches the published renderer', () => {
  const md = '中文$a_i^2$公式与$O(n\\log n)$复杂度。\n\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$';
  const expected = new JSDOM(render(md)).window.document;
  const actual = preview(md);
  assert.equal(actual.querySelectorAll('.katex').length, 3);
  assert.equal(actual.querySelectorAll('.katex-display').length, 1);
  assert.deepEqual([...actual.querySelectorAll('annotation')].map(x => x.textContent),
    [...expected.querySelectorAll('annotation')].map(x => x.textContent));
  assert(actual.querySelector('math'), 'Accessible MathML remains');
});
test('code fences and inline code are never interpreted as formulas', async () => {
  const md = '`$a_i$`\n\n```cpp\n// $x$\nint main() {}\n```';
  assert.equal(preview(md).querySelectorAll('.katex').length, 0);
  assert(!render(md).includes('class="katex"'));
  const post = await hexo.post.render('preview-test.md', { content: md });
  assert(post.content.includes('highlight'), 'Keep existing Hexo syntax highlighting');
});
test('line numbers are enabled only by the exact line-numbers fence option', async () => {
  const post = await hexo.post.render('line-number-test.md', {
    content: '```cpp line-numbers\nint numbered;\n```\n\n```cpp\nint plain;\n```\n\n```cpp line-number\nint typo;\n```',
  });
  const doc = new JSDOM(post.content).window.document;
  const blocks = doc.querySelectorAll('figure.highlight');
  assert.equal(blocks.length, 3);
  assert(blocks[0].querySelector('.gutter'), 'The explicit option displays line numbers');
  assert(!blocks[0].querySelector('figcaption'), 'The option is not displayed as a caption');
  assert(!blocks[1].querySelector('.gutter'), 'A normal cpp fence has no line numbers');
  assert(!blocks[2].querySelector('.gutter'), 'A misspelled option does not enable line numbers');
});

test('invalid TeX does not crash preview or publication', () => {
  assert(preview('$\\frac{$').querySelector('.katex-error'));
  assert(render('$\\frac{$').includes('katex-error'));
});
test('preview sanitizes scripts, event handlers, forms, and javascript URLs', () => {
  const doc = preview('<script>alert(1)</script><img src="/images/test.png" onerror="bad()"><iframe src="evil"></iframe><form><input></form>\n\n[bad](javascript:alert%281%29)');
  assert.equal(doc.querySelectorAll('script, iframe, form, input').length, 0);
  assert.equal(doc.querySelectorAll('[onerror], [onclick]').length, 0);
  assert(!doc.querySelector('a')?.hasAttribute('href'));
  assert.equal(doc.querySelector('h1').textContent, '<script>bad()</script>');
  assert(!preview('$\\href{javascript:alert(1)}{x}$').querySelector('a[href^="javascript:"]'));
});
test('normal Markdown, tables, image paths, local styles and font files remain available', async () => {
  const doc = preview('# 标题\n\n- 项目\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n![图片](/images/a.png)\n\n> 引用');
  assert(doc.querySelector('.article-content h1'));
  assert(doc.querySelector('table'));
  assert(doc.querySelector('ul'));
  assert(doc.querySelector('blockquote'));
  assert.equal(doc.querySelector('img').getAttribute('src'), '/images/a.png');
  const css = await readFile('source/vendor/katex/katex.min.css', 'utf8');
  for (const [, path] of css.matchAll(/url\(([^)]+)\)/g)) {
    await readFile(`source/vendor/katex/${path}`);
  }
});
test('real editor updates live, supports modes and inserts math without network requests', async () => {
  const html = await readFile('source/admin/index.html', 'utf8');
  const editor = new JSDOM(html, { url: 'https://preview.example/admin/', runScripts: 'outside-only' });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Preview must never request GitHub'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  field.value = '实时$a_i$';
  field.dispatchEvent(new w.Event('input'));
  await new Promise(resolve => setTimeout(resolve, 240));
  const frame = w.document.querySelector('#post-preview');
  assert(frame.srcdoc.includes('katex'));
  assert.equal(frame.getAttribute('sandbox'), 'allow-same-origin');
  w.document.querySelector('[data-editor-toggle-preview]').click();
  assert.equal(w.document.querySelector('#writing-workspace').dataset.mode, 'render');
  w.document.querySelector('[data-editor-toggle-preview]').click();
  assert.equal(w.document.querySelector('#writing-workspace').dataset.mode, 'split');
  w.document.querySelector('#insert-math').click();
  assert(field.value.includes('\\sum_{i=1}^{n}'));
  assert(frame.srcdoc.includes('katex-display'));
  w.document.querySelector('#new-post-button').click();
  assert(frame.srcdoc.includes('在左侧输入正文'));
  editor.window.close();
});

test('full Hexo post pipeline keeps formulas, backslashes, heading IDs and code highlighting', async () => {
  const post = await hexo.post.render('preview-test.md', {
    content: '# 数学笔记\n\n中文$a_i^2$公式\n\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$\n\n```cpp\nint main() {}\n```',
  });
  const doc = new JSDOM(post.content).window.document;
  assert.equal(doc.querySelectorAll('.katex').length, 2);
  assert(doc.querySelector('.katex-display'));
  assert(doc.querySelector('h1[id]'));
  assert(doc.querySelector('.highlight'));
});

test('info/success fold boxes have escaped titles, default labels and Markdown/KaTeX bodies', () => {
  const md = ':::info[思路提示]\n\n**加粗** 与 $a_i$\n\n- 第一条\n- 第二条\n\n:::\n\n:::success[]\n\n已经 AC！\n\n:::';
  for (const doc of [preview(md), new JSDOM(render(md)).window.document]) {
    const boxes = doc.querySelectorAll('details.fold-box');
    assert.equal(boxes.length, 2);
    assert(boxes[0].classList.contains('fold-box--info'));
    assert(boxes[1].classList.contains('fold-box--success'));
    assert.equal(boxes[0].querySelector('summary').textContent, '思路提示');
    assert.equal(boxes[1].querySelector('summary').textContent, '成功');
    assert(!boxes[0].hasAttribute('open'), 'Closed by default');
    assert(boxes[0].querySelector('strong'));
    assert.equal(boxes[0].querySelectorAll('li').length, 2);
    assert(boxes[0].querySelector('.katex'));
    assert.equal(boxes[1].querySelector('.fold-box-body').textContent.trim(), '已经 AC！');
  }
  const emptyTitle = preview(':::info[]\n:::\n');
  assert.equal(emptyTitle.querySelector('summary').textContent, '提示');
  const title = preview(':::info[<img src=x onerror=bad()>]\n内容\n:::\n');
  assert.equal(title.querySelector('summary').textContent, '<img src=x onerror=bad()>');
  assert(!title.querySelector('summary img'));
});

test('warning and error boxes support bare and custom titles in preview and published posts', async () => {
  const md = ':::warning\n注意 **边界** 与 $a_i$\n:::\n\n:::error[自定义 <script>]\n错误内容\n:::\n\n:::warning[外层]\n:::error\n内层\n:::\n:::';
  const published = await hexo.post.render('new-folds.md', { content: md });
  for (const doc of [preview(md), new JSDOM(published.content).window.document]) {
    const warning = doc.querySelector('.fold-box--warning');
    const error = doc.querySelector('.fold-box--error');
    assert.equal(warning.querySelector('summary').textContent, '警告');
    assert(warning.querySelector('strong'));
    assert(warning.querySelector('.katex'));
    assert.equal(error.querySelector('summary').textContent, '自定义 <script>');
    assert.equal(error.querySelector('script'), null);
    assert.equal(doc.querySelector('.fold-box--warning .fold-box--error summary').textContent, '错误');
    assert.equal(doc.querySelectorAll('details.fold-box').length, 4);
  }
  for (const kind of ['warning', 'error']) {
    assert.equal(preview(`:::${kind}[]\n内容\n:::`).querySelector('summary').textContent, kind === 'warning' ? '警告' : '错误');
    assert.equal(preview(`\`\`\`md\n:::${kind}\n内容\n:::\n\`\`\``).querySelectorAll('details').length, 0);
    assert.equal(preview(`:::${kind}\n内容未闭合`).querySelectorAll('details').length, 0);
  }
});

test('warning and error colors have dark and light theme overrides', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  for (const kind of ['warning', 'error']) {
    assert.match(css, new RegExp(`\\.article-content \\.fold-box--${kind}\\s*\\{[^}]*--fold-color:[^;]+;[^}]*--fold-tint:`));
    assert.match(css, new RegExp(`html\\[data-theme="light"\\] \\.article-content \\.fold-box--${kind}\\s*\\{[^}]*--fold-color:[^;]+;[^}]*--fold-tint:`));
  }
});

test('fold boxes support nesting, consecutive blocks and paragraphs without blank lines', () => {
  const md = '前面的正文\n:::info[外层]\n开始\n\n:::success[内层]\n**结果**\n:::\n\n结束\n:::\n:::info[第二个]\n第二个正文\n:::\n后面的正文';
  for (const doc of [preview(md), new JSDOM(render(md)).window.document]) {
    assert.equal(doc.querySelectorAll('details').length, 3);
    assert.equal(doc.querySelector('details details summary').textContent, '内层');
    assert(doc.querySelector('details details strong'));
    assert(doc.body.textContent.includes('后面的正文'));
  }
});

test('fold syntax inside code stays literal; code inside a fold does not close it', async () => {
  const md = ':::info[代码示例]\n\n```md\n:::success[不是折叠框]\n:::\n```\n\n代码之后的内容\n:::';
  const published = await hexo.post.render('fold-test.md', { content: md });
  for (const doc of [preview(md), new JSDOM(published.content).window.document]) {
    assert.equal(doc.querySelectorAll('details').length, 1);
    assert(doc.querySelector('details code, details .highlight').textContent.includes(':::success'));
    assert(doc.querySelector('.fold-box-body').textContent.includes('代码之后的内容'));
  }
  const rawCode = '```md\n:::info[代码]\n内容\n:::\n```\n\n`:::success[]`';
  assert.equal(preview(rawCode).querySelectorAll('details').length, 0);
  assert.equal(new JSDOM((await hexo.post.render('fold-test.md', { content: rawCode })).content).window.document.querySelectorAll('details').length, 0);
  const tildes = ':::success[波浪线围栏]\n\n~~~~md\n:::\n~~~\n~~~~\n\n正文\n:::';
  assert.equal(preview(tildes).querySelectorAll('details').length, 1);
  assert(preview(tildes).querySelector('details code').textContent.includes(':::'));
});

test('unclosed or unsupported containers remain literal and preserve following text', () => {
  for (const md of [':::info[未闭合]\n\n正文\n\n# 后续标题', ':::unknown[未知类型]\n正文\n:::', ':::success\n正文\n:::']) {
    for (const doc of [preview(md), new JSDOM(render(md)).window.document]) {
      assert.equal(doc.querySelectorAll('details').length, 0);
      assert(doc.body.textContent.includes(':::'));
      assert(doc.body.textContent.includes('正文'));
    }
  }
});

test('full Hexo pipeline renders headings, highlighted code and display math inside folds', async () => {
  const md = ':::success[完整文章]\n\n## 标题\n\n$$\n\\sum_{i=1}^{n} i\n$$\n\n```cpp\nint main() {}\n```\n\n:::';
  const post = await hexo.post.render('fold-test.md', { content: md });
  const doc = new JSDOM(post.content).window.document;
  assert(doc.querySelector('details h2[id]'));
  assert(doc.querySelector('details .highlight'));
  assert(doc.querySelector('details .katex-display'));
  assert(preview(md).querySelector('details .katex-display'));
});

test('editor inserts all fold box templates and updates the preview without saving', async () => {
  const html = await readFile('source/admin/index.html', 'utf8');
  const editor = new JSDOM(html, { url: 'https://preview.example/admin/', runScripts: 'outside-only' });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Inserting a fold box must not save or fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const select = w.document.querySelector('#insert-fold');
  for (const kind of ['info', 'success', 'warning', 'error']) {
    select.value = kind;
    select.dispatchEvent(new w.Event('change'));
    assert(w.document.querySelector('#f-body').value.includes(`:::${kind}[`));
    const doc = new JSDOM(w.document.querySelector('#post-preview').srcdoc).window.document;
    assert(doc.querySelector(`details.fold-box--${kind}`));
    assert.equal(select.value, '');
  }
  editor.window.close();
});

test('live preview preserves fold states with stable keys, including duplicate and nested titles', () => {
  const md = ':::info[提示]\n\n:::success[内层]\n内容\n:::\n\n:::\n\n:::info[提示]\n第二个\n:::';
  const original = new JSDOM(dom.window.MinxiPreview.document({ body: md })).window.document;
  const folds = [...original.querySelectorAll('details.fold-box')];
  const keys = folds.map(fold => fold.dataset.previewFoldKey);
  assert.equal(new Set(keys).size, 3, 'Duplicate labels must have distinct keys');
  const updated = new JSDOM(dom.window.MinxiPreview.document({
    body: md.replace('内容', '**新内容**'), title: '新文章标题', openFolds: keys.slice(0, 2),
  })).window.document;
  const updatedFolds = [...updated.querySelectorAll('details.fold-box')];
  assert.deepEqual(updatedFolds.map(fold => fold.dataset.previewFoldKey), keys);
  assert(updatedFolds[0].open);
  assert(updatedFolds[1].open);
  assert(!updatedFolds[2].open);
  assert(updated.querySelector('details details strong'));
  const fresh = new JSDOM(dom.window.MinxiPreview.document({ body: md })).window.document;
  assert.equal(fresh.querySelectorAll('details[open]').length, 0, 'New articles start folded');
});

test('blocks carry source start and end lines, including fold interiors', () => {
  const md = '段一\n\n:::info[提示]\n内部一\n\n内部二\n:::\n\n```plot\ny = x\n```\n\n```graph\nnode: A\n```\n\n尾段';
  const doc = preview(md);
  const blocks = [...doc.querySelector('.article-content').children];
  const fold = blocks.find((el) => el.classList.contains('fold-box'));
  const plot = blocks.find((el) => el.classList.contains('md-plot'));
  const graph = blocks.find((el) => el.classList.contains('md-graph'));
  assert.equal(fold.dataset.sourceLine, '3', '折叠框起始行');
  assert.ok(Number(fold.dataset.sourceEndLine) > 7, '折叠框带结束行（覆盖内部全部源码）');
  assert.deepEqual(
    [...fold.querySelectorAll('.fold-box-body > *')].map((el) => el.dataset.sourceLine),
    ['4', '6'],
    '折叠框内部块也标了源码行，展开时可逐块对齐',
  );
  assert.equal(plot.dataset.sourceLine, '9', '函数图起始行');
  assert.equal(graph.dataset.sourceLine, '13', '关系图起始行');
  for (const el of [plot, graph]) {
    assert.ok(Number(el.dataset.sourceEndLine) > Number(el.dataset.sourceLine), '图块带结束行，供整块对齐判定范围');
  }
  // 不产生 DOM 的内容（<!-- more -->、链接定义）不能让后面块的行号错位
  const invisible = [...preview('第一段\n\n<!-- more -->\n\n第二段\n\n[ref]: https://example.com\n\n第三段 [ref]').querySelector('.article-content').children];
  assert.deepEqual(
    invisible.map((el) => el.dataset.sourceLine),
    ['1', '5', '9'],
    '注释与链接定义之后，每块仍标真实源码行',
  );
});

test('preview typography matches the published article reading size', () => {
  const html = dom.window.MinxiPreview.document({ title: '标题', body: '正文' });
  assert.ok(html.includes('.article-content{font-size:16px!important;line-height:2'), '预览正文强制与前台文章相同的 16px/2 字号行高，不受 iframe 窄宽断点缩小');
  assert.ok(html.includes('h1{font-size:33px;line-height:1.55'), '预览标题与前台文章标题字号一致');
});

test('incremental patch only updates changed blocks and keeps figure DOM nodes', () => {
  const md = '第一段\n\n```graph\nnode: A ; x=0 ; y=0\nnode: B ; x=100 ; y=0\nedge: A - B\n```\n\n最后一段';
  const doc = preview(md);
  dom.window.MinxiPreview.enhance(doc);
  const content = doc.querySelector('.article-content');
  const firstBlock = content.children[0];
  const figure = content.querySelector('.md-graph');
  const lastBlock = content.children[2];
  assert.ok(figure.classList.contains('is-interactive'), '图块已增强成交互状态');

  // 只改第一段文字：图块与最后一段的 DOM 节点必须原样保留（不重渲染、不闪）。
  const ok = dom.window.MinxiPreview.patch(doc, { title: '新标题', body: '第一段改了一点\n\n```graph\nnode: A ; x=0 ; y=0\nnode: B ; x=100 ; y=0\nedge: A - B\n```\n\n最后一段' });
  assert.equal(ok, true);
  assert.equal(doc.querySelector('h1').textContent, '新标题', '标题就地更新');
  assert.equal(content.children[0].textContent, '第一段改了一点', '变化的块更新内容');
  assert.equal(content.querySelector('.md-graph'), figure, '源码没变的图块保留原 DOM 节点（交互状态不丢）');
  assert.equal(content.children[2], lastBlock, '没变的块保留原 DOM 节点');

  // 插入新段落、删掉旧段落：逐块增删，不整页替换。
  dom.window.MinxiPreview.patch(doc, { body: '第一段改了一点\n\n```graph\nnode: A ; x=0 ; y=0\nnode: B ; x=100 ; y=0\nedge: A - B\n```\n\n新插入段\n\n最后一段' });
  assert.equal(content.children.length, 4, '新块被插入');
  assert.equal(content.children[2].textContent, '新插入段');
  assert.equal(content.querySelector('.md-graph'), figure, '插入段落后图块仍保留');
});

test('live editor patches the preview in place instead of reloading srcdoc', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Preview patch must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = '第一段';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  const srcdocBefore = frame.srcdoc;
  assert.ok(srcdocBefore.includes('第一段'), '首次仍整页灌入');

  // 模拟 iframe 已加载出正文文档：后续输入应走增量 patch，不再重灌 srcdoc。
  const doc = frame.contentDocument;
  doc.body.innerHTML = '<h1>未命名文章</h1><p class="article-description"></p><div class="article-content"><p>第一段</p></div>';
  const keptParagraph = doc.querySelector('.article-content p');
  field.value = '第一段改了';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.equal(frame.srcdoc, srcdocBefore, '编辑时不再重灌 srcdoc（不整页重载、不闪）');
  assert.equal(doc.querySelector('.article-content p'), keptParagraph, '未变位置的块保留原节点');
  assert.equal(keptParagraph.textContent, '第一段改了', '变化内容就地更新');
  editor.window.close();
});

test('editor and preview stay aligned and synced without jumping back to the top', async () => {
  const css = await readFile('source/admin/admin.css', 'utf8');
  assert.match(css, /\.writing-workspace \{[^}]*align-items: stretch/, '编辑区和预览区两端对齐');
  assert.match(css, /\.writing-workspace \{[^}]*height: 65vh/, '分屏工作区有统一高度');
  assert.match(css, /\.writing-workspace \.code-area \{[^}]*height: 100%/, '编辑区撑满对齐高度');
  assert.match(css, /#post-preview \{[^}]*height: 100%/, '预览区撑满对齐高度');

  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  // 先完成首次渲染，后续编辑属于同一篇文章的增量更新，不应再重置滚动。
  field.value = '初始正文';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  frame.dispatchEvent(new w.Event('load'));
  await new Promise((resolve) => setTimeout(resolve, 90));
  const previewDoc = frame.contentDocument;
  if (!previewDoc.scrollingElement) {
    Object.defineProperty(previewDoc, 'scrollingElement', { configurable: true, get: () => previewDoc.documentElement });
  }
  const previewScroll = previewDoc.scrollingElement;
  assert.ok(previewScroll, '预览有可滚动根元素');
  const metric = (element, height, client, get, set) => {
    Object.defineProperties(element, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => client },
      scrollTop: { configurable: true, get, set },
    });
  };
  let editorTop = 400;
  let previewTop = 0;
  metric(field, 1000, 200, () => editorTop, (value) => { editorTop = value; });
  field.style.paddingBottom = '0px'; // 本用例的几何不含文末留白；留白排除另有专门用例
  metric(previewScroll, 1600, 200, () => previewTop, (value) => { previewTop = value; });

  // 预览块带源码行号，编辑区按行锚点同步（无锚点时才退回比例）。
  const stamped = preview('# 标题\n\n第一段\n\n第二段');
  assert.deepEqual([...stamped.querySelectorAll('.article-content > [data-source-line]')].map((el) => el.dataset.sourceLine), ['1', '3', '5'], '预览顶层块标有源码起始行');
  const adminJs = await readFile('source/admin/admin.js', 'utf8');
  assert.ok(adminJs.includes('collectScrollAnchors') && adminJs.includes('syncPreviewScroll'), '同步走参考编辑器的行锚点单向对齐');
  assert.ok(adminJs.includes('scroll.style.scrollBehavior = "auto"'), '程序对齐关闭平滑滚动，直接落位无滚动动画');
  assert.ok(adminJs.includes('previewFrame.style.visibility = "hidden"') && adminJs.includes('revealAlignedPreview'), '重渲染先隐藏新预览，对齐完成后才显示，不先露最前端');
  assert.ok(!adminJs.includes('syncEditorToPreview') && !adminJs.includes('isSyncEcho'), '单向同步：预览不反写编辑区，没有回声守卫');

  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(previewTop, 700, '编辑区滚到一半时预览按比例对齐到一半（同步经 rAF 合并）');

  frame.dispatchEvent(new w.Event('load'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.equal(previewTop, 700, '重新渲染后按编辑区当前位置重新对齐，不回最前端');
  // 单向同步（参考编辑器同款）：在预览里滚动不反写编辑区。
  previewTop = 1050;
  frame.contentWindow.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.equal(editorTop, 400, '预览滚动不带动编辑区（单向同步）');
  assert.equal(previewTop, 1050, '预览自己的滚动位置不被编辑区抢回去');

  // 再次编辑触发重新渲染：仍以编辑区为准对齐，不回到头。
  field.value = '改了一点正文，触发重新渲染';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  const renderedDoc = frame.contentDocument;
  if (!renderedDoc.scrollingElement) {
    Object.defineProperty(renderedDoc, 'scrollingElement', { configurable: true, get: () => renderedDoc.documentElement });
  }
  metric(renderedDoc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });
  frame.dispatchEvent(new w.Event('load'));
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(previewTop, 700, '重新渲染后预览按编辑区对齐到对应位置，不回头');
  editor.window.close();
});

test('view mode changes do not reload an unchanged live preview', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Preview must never submit'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  let renders = 0;
  const renderDocument = w.MinxiPreview.document;
  w.MinxiPreview.document = (input) => { renders++; return renderDocument(input); };
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  w.document.querySelector('#new-post-button').click();
  const baseline = renders;
  for (const mode of ['edit', 'split']) {
    w.document.querySelector(`[data-editor-mode="${mode}"]`).click();
  }
  assert.equal(renders, baseline);
  w.document.querySelector('#new-post-button').click();
  assert.equal(renders, baseline + 1, 'Opening a new article resets the preview even with identical inputs');
  editor.window.close();
});

test('zen (pure) editor mode hides the chrome, keeps the draft and exits with Esc', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Zen mode must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  field.value = '纯净模式里写的草稿';
  w.document.querySelector('[data-editor-mode="zen"]').click();
  assert.equal(w.document.querySelector('#writing-workspace').dataset.mode, 'zen');
  assert.ok(w.document.body.classList.contains('zen-editing'), '纯净模式给 body 打上 zen-editing 标记');
  assert.equal(field.value, '纯净模式里写的草稿', '切换模式不丢未保存内容');
  const css = await readFile('source/admin/admin.css', 'utf8');
  assert.match(css, /body\.zen-editing \.admin-topbar/, '纯净模式隐藏后台顶栏');
  assert.match(css, /\.writing-workspace\[data-mode="zen"\] \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/, '纯净模式是左编辑右预览的专注分屏');
  assert.ok(!/\.writing-workspace\[data-mode="zen"\] #post-preview \{[^}]*display: none/.test(css), '纯净模式不再隐藏预览区');
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(w.document.querySelector('#writing-workspace').dataset.mode, 'split', 'Esc 退回分屏');
  assert.ok(!w.document.body.classList.contains('zen-editing'));
  assert.equal(field.value, '纯净模式里写的草稿', '退出纯净模式也不丢内容');
  editor.window.close();
});

test('preview scrolling stays independent and re-render re-aligns to the editor', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = '第一段\\n\\n第二段\\n\\n第三段';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  frame.dispatchEvent(new w.Event('load'));
  const metric = (element, height, client, get, set) => {
    Object.defineProperties(element, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => client },
      scrollTop: { configurable: true, get, set },
    });
  };
  let editorTop = 0;
  let previewTop = 0;
  metric(field, 1000, 200, () => editorTop, (value) => { editorTop = value; });
  field.style.paddingBottom = '0px'; // 本用例的几何不含文末留白；留白排除另有专门用例
  const doc = frame.contentDocument;
  if (!doc.scrollingElement) {
    Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  }
  metric(doc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });
  // 编辑区滚到一半，预览跟随到一半。
  editorTop = 400;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 700, '编辑区滚动带动预览');
  // 单向同步：在预览（编译）区滚动，编辑区不被反向带动（参考编辑器同款，
  // 消除双向回声拉扯）；预览自己的位置保持不变。
  previewTop = 1050;
  frame.contentWindow.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(editorTop, 400, '预览区滚动不反写编辑区');
  assert.equal(previewTop, 1050, '预览滚动位置保持');
  // 触发重新渲染后，预览按编辑区的位置重新对齐，不得跳回最前端。
  field.value = '第一段改了一点\\n\\n第二段\\n\\n第三段';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  const renderedDoc = frame.contentDocument;
  if (!renderedDoc.scrollingElement) {
    Object.defineProperty(renderedDoc, 'scrollingElement', { configurable: true, get: () => renderedDoc.documentElement });
  }
  metric(renderedDoc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });
  frame.dispatchEvent(new w.Event('load'));
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(previewTop, 700, '重新渲染后预览按编辑区对齐，不跳回顶部');
  editor.window.close();
});

test('Shift+ArrowUp opens a searchable LaTeX symbol picker and inserts at the saved caret', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('LaTeX picker must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const picker = w.document.querySelector('#latex-picker');
  const search = w.document.querySelector('#latex-symbol-search');
  const openWithShortcut = () => {
    field.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true, cancelable: true }));
  };
  const searchFor = (query) => {
    search.value = query;
    search.dispatchEvent(new w.Event('input', { bubbles: true }));
    return [...w.document.querySelectorAll('#latex-symbol-grid .latex-symbol-card')];
  };

  assert.ok(w.document.querySelector('#insert-latex-symbol'), '工具栏有 LaTeX 符号入口');
  field.value = '公式：$$';
  field.focus();
  field.setSelectionRange(4, 4);
  field.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
  assert.equal(picker.hidden, true, '普通上箭头不打开符号搜索');
  openWithShortcut();
  assert.equal(picker.hidden, false, 'Shift+上箭头打开符号搜索');

  let cards = searchFor('正负');
  assert.equal(w.document.querySelector('#latex-symbol-command').textContent, '\\pm', '中文别名「正负」应找到 \\pm');
  assert.ok(cards.length >= 1);
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.equal(picker.hidden, true, 'Enter 插入后关闭');
  assert.equal(field.value, '公式：$\\pm$', '符号插回打开面板前的光标处');
  assert.deepEqual(JSON.parse(w.localStorage.getItem('minxi:latex-recent')), ['\\pm'], '最近使用会被记住');

  field.setSelectionRange(field.value.length, field.value.length);
  openWithShortcut();
  cards = searchFor('分数');
  assert.equal(w.document.querySelector('#latex-symbol-command').textContent, '\\frac{}{}', '搜「分数」优先给出分式模板');
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.ok(field.value.endsWith('\\frac{}{}$$') || field.value.includes('\\frac{}{}'), '分式模板已插入');
  const fracAt = field.value.indexOf('\\frac{}{}');
  assert.equal(field.selectionStart, fracAt + 6, '插入分式后光标落在第一个花括号里');

  field.value = 'A选中的文字B';
  field.setSelectionRange(1, 6);
  openWithShortcut();
  searchFor('积分');
  assert.equal(w.document.querySelector('#latex-symbol-command').textContent, '\\int_{}^{}', '搜「积分」给出带上下限的积分模板');
  const beforeCancel = field.value;
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(picker.hidden, true, 'Esc 关闭符号搜索');
  assert.equal(field.value, beforeCancel, 'Esc 取消时不修改正文');
  assert.equal(field.selectionStart, 1, '取消后恢复原选区起点');
  assert.equal(field.selectionEnd, 6, '取消后恢复原选区终点');

  // 长命令与宽预览必须完整显示：命令名可换行、宽公式走缩小预览，不被省略号/裁切吃掉。
  const adminCss = await readFile('source/admin/admin.css', 'utf8');
  const nameRule = adminCss.match(/\.latex-symbol-name \{[^}]*\}/)?.[0] || '';
  const previewRule = adminCss.match(/\.latex-symbol-preview \{[^}]*\}/)?.[0] || '';
  assert.ok(!nameRule.includes('ellipsis') && !nameRule.includes('nowrap'), '符号命令名不再单行省略截断');
  assert.ok(previewRule.includes('overflow: visible') && !previewRule.includes('nowrap'), '符号预览不再裁切高/宽公式');
  // 分类栏等固定条不可被卡片的纵向弹性布局压扁，只有符号网格能伸缩滚动
  const tabsRule = adminCss.match(/\.latex-category-tabs \{[^}]*\}/)?.[0] || '';
  const gridRule = adminCss.match(/\.latex-symbol-grid \{[^}]*\}/)?.[0] || '';
  assert.ok(tabsRule.includes('flex: none'), '分类栏保持自身高度，不被弹性收缩压扁');
  assert.ok(gridRule.includes('flex: 1 1 auto'), '符号网格是唯一可伸缩区域');
  for (const fixedBar of ['.latex-picker-head', '.latex-picker-search', '.latex-picker-foot']) {
    const rule = adminCss.match(new RegExp(`\\${fixedBar} \\{[^}]*\\}`))?.[0] || '';
    assert.ok(rule.includes('flex: none'), `${fixedBar} 保持自身高度`);
  }
  openWithShortcut();
  const matrixCards = searchFor('矩阵');
  const matrixCard = matrixCards.find((card) => card.querySelector('.latex-symbol-name')?.textContent.includes('begin{matrix}'));
  assert.ok(matrixCard, '能搜到矩阵符号');
  assert.equal(matrixCard.querySelector('.latex-symbol-name').textContent, '\\begin{matrix}…\\end{matrix}', '卡片显示完整命令名');
  assert.ok(matrixCard.querySelector('.latex-symbol-preview').classList.contains('is-wide'), '矩阵宽预览用缩小字号完整显示');
  assert.ok(matrixCard.querySelector('.latex-symbol-preview').innerHTML.length > 0, '矩阵预览已渲染');
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  // 纯净模式里 Esc 应先关符号面板，不能顺手退出纯净模式。
  w.document.querySelector('[data-editor-mode="zen"]').click();
  field.focus();
  openWithShortcut();
  assert.equal(picker.hidden, false);
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(picker.hidden, true);
  assert.equal(w.document.querySelector('#writing-workspace').dataset.mode, 'zen', '关符号面板后仍留在纯净模式');
  editor.window.close();
});

test('admin writes dragged graph positions back into the matching graph fence', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Graph position commit must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = [
    '第一段',
    '',
    '```graph',
    'node: A ; x=0 ; y=0',
    'node: B ; x=100 ; y=0',
    'edge: A - B',
    '```',
    '',
    '```graph',
    'node: A[7] ; label=起点 ; color=red',
    'edge: A - C',
    '```',
  ].join('\n');
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  frame.dispatchEvent(new w.Event('load'));
  const doc = frame.contentDocument;
  const fire = (detail) => {
    doc.dispatchEvent(new frame.contentWindow.CustomEvent('minxi:graph-positions', { detail }));
  };
  fire({ graphIndex: 1, reset: false, positions: { A: { x: 12.5, y: -3 }, C: { x: 40, y: 50 } } });
  assert.match(field.value, /node: A\[7\] ; label=起点 ; color=red ; x=12\.5 ; y=-3/, '已有 node 行保留点权与其它选项并写回坐标');
  assert.match(field.value, /node: C ; x=40 ; y=50/, '边里隐式出现的点补一行坐标');
  assert.match(field.value, /node: A ; x=0 ; y=0/, '第一张图的源码不被改动');
  fire({ graphIndex: 1, reset: true, positions: {} });
  assert.doesNotMatch(field.value.split('```graph')[2], /x=|y=/, '重置会删掉该图的 x/y 坐标恢复自动布局');
  editor.window.close();
});

test('admin writes graph node weights set from the preview back into source', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Graph node weight commit must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = [
    '```graph',
    'node: A[7] ; label=起点 ; color=red ; x=1 ; y=2',
    'edge: A - C',
    '```',
  ].join('\n');
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  frame.dispatchEvent(new w.Event('load'));
  const doc = frame.contentDocument;
  const fire = (detail) => {
    doc.dispatchEvent(new frame.contentWindow.CustomEvent('minxi:graph-node-weight', { detail }));
  };
  fire({ graphIndex: 0, nodeId: 'A', weight: 9.5 });
  assert.match(field.value, /node: A ; label=起点 ; color=red ; x=1 ; y=2 ; weight=9\.5/, '已有 node 行更新点权并保留坐标与其它选项');
  fire({ graphIndex: 0, nodeId: 'C', weight: 3 });
  assert.match(field.value, /node: C ; weight=3/, '边里隐式出现的点补一行点权');
  fire({ graphIndex: 0, nodeId: 'A', weight: null });
  assert.doesNotMatch(field.value.split('\n')[1], /weight|7/, '清除点权删掉选项和方括号写法');
  assert.match(w.document.querySelector('#preview-status').textContent, /点权已从源码清除/, '清除后状态栏有提示');
  editor.window.close();
});

test('editor-lead scrolling syncs the preview and re-render does not jump to the top', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = '第一段\n\n第二段\n\n第三段';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  frame.dispatchEvent(new w.Event('load'));
  const metric = (element, height, client, get, set) => {
    Object.defineProperties(element, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => client },
      scrollTop: { configurable: true, get, set },
    });
  };
  let editorTop = 0;
  let previewTop = 0;
  metric(field, 1000, 200, () => editorTop, (value) => { editorTop = value; });
  field.style.paddingBottom = '0px'; // 本用例的几何不含文末留白；留白排除另有专门用例
  const doc = frame.contentDocument;
  if (!doc.scrollingElement) {
    Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  }
  metric(doc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });

  // 在编辑区滚到一半：预览必须被带到对应位置（此前报修编辑侧不起效）。
  editorTop = 400;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 700, '编辑区滚动应带动预览同步到对应位置');

  // 继续输入触发重新渲染：编辑区是主导侧，预览仍停在对应位置，不得跳回最前端。
  field.value = '第一段改了一点\n\n第二段\n\n第三段';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  const renderedDoc = frame.contentDocument;
  if (!renderedDoc.scrollingElement) {
    Object.defineProperty(renderedDoc, 'scrollingElement', { configurable: true, get: () => renderedDoc.documentElement });
  }
  metric(renderedDoc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });
  frame.dispatchEvent(new w.Event('load'));
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(previewTop, 700, '编辑区主导时重新渲染后预览不回顶部');
  editor.window.close();
});

test('editor can scroll past the end until the last line reaches the top', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Editor overscroll must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  field.value = '第一行\n最后一行';
  field.style.fontSize = '10px';
  field.style.lineHeight = '20px';
  field.style.paddingTop = '10px';
  Object.defineProperty(field, 'clientHeight', { configurable: true, get: () => 400 });

  w.dispatchEvent(new w.Event('resize'));
  assert.equal(field.style.paddingBottom, '370px', '底部只加显示留白：编辑区高 - 顶部内边距 - 一行高');
  assert.equal(field.value, '第一行\n最后一行', '滑过文末靠留白实现，不往正文里塞空行');

  // 编辑区变矮（切模式/移动端）时留白跟着重算，最后一行始终能到顶部。
  Object.defineProperty(field, 'clientHeight', { configurable: true, get: () => 220 });
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(field.style.paddingBottom, '190px', '高度变化后文末留白同步重算');
  editor.window.close();
});

test('overscroll blank space is excluded from scroll sync percentages', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = '第一段\n\n第二段\n\n第三段';
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  frame.dispatchEvent(new w.Event('load'));
  const metric = (element, height, client, get, set) => {
    Object.defineProperties(element, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => client },
      scrollTop: { configurable: true, get, set },
    });
  };
  let editorTop = 0;
  let previewTop = 0;
  // 物理可滚范围 1200 = 正文 830 + 文末留白 370（编辑区高 200 时留白约一屏）。
  metric(field, 1400, 200, () => editorTop, (value) => { editorTop = value; });
  field.style.paddingBottom = '370px';
  const doc = frame.contentDocument;
  if (!doc.scrollingElement) {
    Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  }
  metric(doc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });

  // 正文滚到一半（415 / 830）：预览必须到一半，而不是被留白稀释到 415/1200。
  editorTop = 415;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 700, '百分比按正文范围算，不含文末留白');

  // 继续滑进留白区（正文早已到底）：预览停在底部，不需要把最后一行拉到最顶端才翻完。
  editorTop = 1200;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 1400, '留白行程被钳到文末，预览直接到底');
  editor.window.close();
});

test('scroll sync keeps following near the bottom instead of freezing at the overscroll boundary', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  // 镜像层每行 24px（行高也 24px），模拟真实长文的行坐标。
  Object.defineProperty(w.HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get() {
      const parent = this.parentElement;
      if (parent?.getAttribute?.('aria-hidden') === 'true') {
        const index = [...parent.children].indexOf(this);
        if (index >= 0) return index * 24;
      }
      return 0;
    },
  });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      const parent = this.parentElement;
      return parent?.getAttribute?.('aria-hidden') === 'true' ? 24 : 0;
    },
  });
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  field.value = Array.from({ length: 70 }, (_, index) => `第 ${index + 1} 行`).join('\n');
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  const metric = (element, height, client, get, set) => {
    Object.defineProperties(element, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => client },
      scrollTop: { configurable: true, get, set },
    });
  };
  let editorTop = 0;
  let previewTop = 0;
  // 物理行程 1680 = 正文行程 1310 + 文末留白 370；旧逻辑把位置钳到 1310，
  // 滚过 1310 后预览就冻住，最后一程完全不跟随。
  metric(field, 1880, 200, () => editorTop, (value) => { editorTop = value; });
  field.style.paddingBottom = '370px';
  const doc = frame.contentDocument;
  doc.body.innerHTML = '<h1>未命名文章</h1><p class="article-description"></p><div class="article-content">'
    + '<p data-source-line="1" data-source-end-line="2">开头</p>'
    + '<p data-source-line="65" data-source-end-line="70">结尾</p></div>';
  if (!doc.scrollingElement) {
    Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  }
  metric(doc.scrollingElement, 1600, 200, () => previewTop, (value) => { previewTop = value; });
  const place = (selector, top, height) => {
    const el = doc.querySelector(selector);
    el.__pv = top; el.__h = height;
    return el;
  };
  place('.article-content > p', 0, 24);
  place('.article-content > p:last-child', 1200, 200);
  doc.defaultView.HTMLElement.prototype.getBoundingClientRect = function rect() {
    return {
      top: (this.__pv || 0) - previewTop, bottom: (this.__pv || 0) - previewTop + (this.__h || 0),
      height: this.__h || 0, left: 0, right: 100, width: 100, x: 0, y: (this.__pv || 0) - previewTop, toJSON() {},
    };
  };

  // 滚过「扣除留白」的边界（1310）之后，预览仍应继续向下跟随。
  editorTop = 1600;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.ok(previewTop > 1250, `接近底部时预览应继续跟随，实际 ${previewTop}`);

  // 编辑区真正到底时，预览必须同时到底。
  editorTop = 1680;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 1400, '编辑区到底时预览同时到底');
  editor.window.close();
});

test('folds, graphs and plots drift proportionally during scroll sync', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  // 镜像层每行 24px：用行号在兄弟中的序号模拟 offsetTop（JSDOM 无布局）。
  Object.defineProperty(w.HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get() {
      const parent = this.parentElement;
      if (parent?.getAttribute?.('aria-hidden') === 'true') {
        const index = [...parent.children].indexOf(this);
        if (index >= 0) return index * 24;
      }
      return 0;
    },
  });
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  const md = '段一\n\n:::info[提示]\n内部甲\n\n内部乙\n:::\n\n```graph\nnode: A\nedge: A - A\n```\n\n尾段\n\n```plot\nf: x\n```\n\n末尾';
  field.value = md;
  field.dispatchEvent(new w.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 260));
  const metric = (element, height, client, get, set) => {
    Object.defineProperties(element, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => client },
      scrollTop: { configurable: true, get, set },
    });
  };
  let editorTop = 0;
  let previewTop = 0;
  metric(field, 480, 20, () => editorTop, (value) => { editorTop = value; });
  field.style.paddingBottom = '0px';
  const doc = frame.contentDocument;
  doc.body.innerHTML = '<h1>未命名文章</h1><p class="article-description"></p><div class="article-content">'
    + '<p data-source-line="1" data-source-end-line="2">段一</p>'
    + '<details class="fold-box" data-source-line="3" data-source-end-line="8"><summary>提示</summary><div class="fold-box-body">'
    + '<p data-source-line="4" data-source-end-line="5">内部甲</p><p data-source-line="6" data-source-end-line="7">内部乙</p></div></details>'
    + '<figure class="md-graph" data-source-line="9" data-source-end-line="13"></figure>'
    + '<p data-source-line="14" data-source-end-line="15">尾段</p>'
    + '<figure class="md-plot" data-source-line="16" data-source-end-line="19"></figure>'
    + '<p data-source-line="20" data-source-end-line="21">末尾</p></div>';
  if (!doc.scrollingElement) {
    Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  }
  metric(doc.scrollingElement, 1300, 200, () => previewTop, (value) => { previewTop = value; });
  const place = (selector, top, height) => {
    const el = doc.querySelector(selector);
    el.__pv = top; el.__h = height;
    return el;
  };
  place('.article-content > p', 0, 24);
  const fold = place('.fold-box', 48, 56);
  place('.md-graph', 200, 480);
  place('.md-plot', 760, 240);
  doc.defaultView.HTMLElement.prototype.getBoundingClientRect = function rect() {
    return {
      top: (this.__pv || 0) - previewTop, bottom: (this.__pv || 0) - previewTop + (this.__h || 0),
      height: this.__h || 0, left: 0, right: 100, width: 100, x: 0, y: (this.__pv || 0) - previewTop, toJSON() {},
    };
  };

  // 编辑位置落在折叠框源码范围内：预览不再钉在块顶，而是按「在折叠框内
  // 的行位置比例」映射到它的渲染高度上缓慢下移（仿洛谷）。折叠框源码
  // 第 3~8 行（镜像 48~168px）、渲染占 48~104px：滚到源码中点（108px，
  // 比例 0.5）时预览应漂移过渲染高度的一半（76px），而不是停在 48px。
  editorTop = 108;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 76, '折叠框内按位置比例缓慢下移');
  // 刚进入折叠框时仍对齐块顶。
  editorTop = 48;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 48, '折叠框起点对齐块顶');

  // 编辑位置落在 graph 源码内部：与折叠框一样按块内行位置比例映射到
  // 图的渲染高度。图源码 192~288px、渲染 200~680px：源码中点 240px
  // 应漂移到渲染中点 440px，而不是一直钉在图顶 200px。
  editorTop = 240;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 440, '关系图按块内进度缓慢下移');
  editorTop = 192;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 200, '刚进入关系图时仍对齐图顶');

  // 函数图同理：源码 360~432px、渲染 760~1000px，中点 396px 对应 880px。
  editorTop = 396;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 880, '函数图按块内进度缓慢下移');

  // 折叠框展开后改用内部块锚点：编辑到内部第一块时对齐到该块。
  fold.open = true;
  fold.__h = 200;
  place('.fold-box-body > p', 104, 40);
  editorTop = 72;
  field.dispatchEvent(new w.Event('scroll'));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(previewTop, 104, '折叠框展开时按内部块对齐');
  editor.window.close();
});

test('editor autosaves drafts locally, counts characters, and still warns before leaving', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Autosave must stay local'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const doc = w.document;
  doc.querySelector('#new-post-button').click();
  const field = doc.querySelector('#f-body');
  field.value = '你好世界\n\n第二段 abc';
  field.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match(doc.querySelector('#editor-stats').textContent, /正文共 10 字 · 3 行/, '底部即时统计正文字数（不含空白）与行数');
  await new Promise((resolve) => setTimeout(resolve, 1100)); // 等防抖落盘
  const draft = JSON.parse(w.localStorage.getItem('minxi.admin.draft.__new__') || 'null');
  assert.ok(draft && JSON.parse(draft.snapshot).body.includes('第二段'), '草稿已自动保存到本机');
  assert.match(doc.querySelector('#editor-stats').textContent, /已自动保存/, '底部显示最近自动保存时刻');
  // 自动保存不算已保存：关页面前照样拦截提示。
  const leaveEvent = new w.Event('beforeunload', { cancelable: true });
  w.dispatchEvent(leaveEvent);
  assert.equal(leaveEvent.defaultPrevented, true, '有自动保存草稿时退出仍提示未保存');
  // 重新打开新建编辑器：草稿被恢复，并明确还没提交。
  doc.querySelector('#new-post-button').click();
  assert.equal(field.value, '你好世界\n\n第二段 abc', '重开后恢复自动保存的草稿');
  assert.match(doc.querySelector('#editor-status').textContent, /已恢复 .*自动保存的草稿（还没提交/, '恢复时说明还没提交');
  // 返回列表也要先问一句，而不是因为有草稿就直接放行。
  doc.querySelector('#cancel-edit').click();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(doc.querySelector('#modal').hidden, false, '返回列表前弹未保存确认');
  assert.match(doc.querySelector('#modal-text').textContent, /还没提交到 GitHub/);
  assert.equal(doc.querySelector('#modal-ok').textContent, '仍然离开');
  doc.querySelector('#modal-cancel').click();
  editor.window.close();
});

test('category and tag fields use a searchable multi-select with create support', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Taxonomy picker must stay local'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const doc = w.document;
  doc.querySelector('#new-post-button').click();
  assert.match(doc.querySelector('#f-categories-control').textContent, /学习笔记/, '新建文章默认分类显示为已选 chip');

  // 没有文章索引时，当前已填写的值也必须出现在弹窗里供多选维护。
  const tagsInput = doc.querySelector('#f-tags');
  tagsInput.value = '旧标签, 算法';
  doc.querySelector('#f-tags-control').click();
  assert.equal(doc.querySelector('#taxonomy-picker').hidden, false, '点击标签字段打开选择弹窗');
  assert.equal(doc.querySelector('#taxonomy-picker-title').textContent, '选择标签（可多选）');
  const optionNames = () => [...doc.querySelectorAll('[data-taxonomy-option]')].map((button) => button.dataset.taxonomyOption);
  assert.deepEqual(new Set(optionNames()), new Set(['旧标签', '算法']), '弹窗列出当前已有标签');
  assert.equal(doc.querySelector('[data-taxonomy-option="旧标签"]').getAttribute('aria-pressed'), 'true', '已有标签默认已选');

  // 搜索不到时按 Enter 新建并选中，弹窗保持打开以便继续多选。
  const search = doc.querySelector('#taxonomy-search');
  search.value = '动态规划';
  search.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match(doc.querySelector('#taxonomy-create').textContent, /新建并选中「动态规划」/);
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.equal(search.value, '', '新建后清空搜索框，方便继续选择');
  assert.equal(doc.querySelector('[data-taxonomy-option="动态规划"]').getAttribute('aria-pressed'), 'true', '新建标签立即选中');

  // 点选可反复切换；完成才写回隐藏字段和 chips。
  doc.querySelector('[data-taxonomy-option="旧标签"]').click();
  assert.equal(doc.querySelector('[data-taxonomy-option="旧标签"]').getAttribute('aria-pressed'), 'false', '再次点击取消选择');
  doc.querySelector('[data-taxonomy-option="旧标签"]').click();
  doc.querySelector('#done-taxonomy-picker').click();
  assert.deepEqual(new Set(tagsInput.value.split(',').map((item) => item.trim())), new Set(['旧标签', '算法', '动态规划']), '多选结果写回标签字段');
  assert.equal(doc.querySelector('#taxonomy-picker').hidden, true, '完成后关闭弹窗');
  assert.match(doc.querySelector('#f-tags-control').textContent, /动态规划/, '字段 chips 同步显示新标签');

  // 取消不写回临时选择；字段上的 × 可直接移除单个标签。
  doc.querySelector('#f-categories-control').click();
  search.value = '临时分类';
  search.dispatchEvent(new w.Event('input', { bubbles: true }));
  search.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  doc.querySelector('#cancel-taxonomy-picker').click();
  assert.equal(doc.querySelector('#f-categories').value, '学习笔记', '取消弹窗不改变原分类');
  doc.querySelector('#f-tags-control [data-taxonomy-remove="算法"]').click();
  assert.equal(tagsInput.value.includes('算法'), false, 'chip 上的 × 直接移除标签');
  editor.window.close();
});

test('editor guide is folded and visibility uses pin-style toggle buttons', async () => {
  const html = await readFile('source/admin/index.html', 'utf8');
  assert.match(html, /<details class="editor-guide">/, '写作介绍应放进折叠框');
  assert.ok(!/<details class="editor-guide" open/.test(html), '介绍折叠框默认收起');
  assert.ok(html.includes('函数图 ```plot') && html.includes('points: (x,y)'), '写作说明详细写函数图语法');
  assert.ok(html.includes('关系图 ```graph') && html.includes('weight=5') && html.includes('A -[5]- B') && html.includes('边权（重点）'), '写作说明详细写关系图与边权写法');
  assert.equal(html.includes('id="f-visibility"'), false, '可见性不再用下拉框');
  assert.ok(html.includes('data-visibility="public"') && html.includes('data-visibility="private"'), '可见性是公开/私密按钮组');
  const editor = new JSDOM(html, { url: 'https://preview.example/admin/', runScripts: 'outside-only' });
  const w = editor.window;
  w.scrollTo = () => {};
  w.fetch = () => { throw new Error('Visibility toggle must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const priv = w.document.querySelector('[data-visibility="private"]');
  const pub = w.document.querySelector('[data-visibility="public"]');
  assert.equal(pub.getAttribute('aria-pressed'), 'true', '默认公开');
  priv.click();
  assert.equal(priv.getAttribute('aria-pressed'), 'true', '点私密后按钮选中');
  assert.equal(pub.getAttribute('aria-pressed'), 'false');
  assert.match(w.document.querySelector('#visibility-hint').textContent, /私密/, '私密说明跟随按钮状态');
  assert.match(w.document.querySelector('#url-preview').textContent, /私密文章/, '私密时发布地址提示同步更新');
  pub.click();
  assert.equal(pub.getAttribute('aria-pressed'), 'true', '可切回公开');
  editor.window.close();
});

test('multiline inline matrices render with surrounding text in preview and full publication', async () => {
  const md = '设 $B=\n\n\\begin{bmatrix}\n\n1& 1\\\\\n\n1& 0\n\n\\end{bmatrix}$，然后计算。';
  const post = await hexo.post.render('matrix-test.md', { content: md });
  for (const doc of [preview(md), new JSDOM(render(md)).window.document, new JSDOM(post.content).window.document]) {
    assert.equal(doc.querySelectorAll('.katex').length, 1);
    assert.equal(doc.querySelectorAll('.katex-error').length, 0);
    assert(doc.querySelector('annotation').textContent.includes('bmatrix'));
    assert(doc.body.textContent.includes('然后计算'));
  }
});
test('multiline math preprocessing leaves code, escaped dollars and display blocks alone', () => {
  const preprocess = require('../lib/inline-math.cjs');
  const source = '```tex\n$x\ny$\n```\n\n`$x\ny$`\n\n\\$literal\n\n$$\na\\\\\nb\n$$';
  assert.equal(preprocess(source), source);
});

test('preview reaching the bottom never sends the editor into overscroll padding', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), {
    url: 'https://preview.example/admin/', runScripts: 'outside-only',
  });
  const w = editor.window;
  w.fetch = () => { throw new Error('Scroll sync must not fetch'); };
  w.eval(await readFile('source/admin/preview.js', 'utf8'));
  w.eval(await readFile('source/admin/admin.js', 'utf8'));
  const field = w.document.querySelector('#f-body');
  const frame = w.document.querySelector('#post-preview');
  const doc = frame.contentDocument;
  field.value = '第一行\n第二行';
  doc.body.innerHTML = '<div class="article-content"><p data-source-line="1" data-source-end-line="2">内容</p></div>';
  if (!doc.scrollingElement) Object.defineProperty(doc, 'scrollingElement', { configurable: true, get: () => doc.documentElement });
  let editorTop = 200, previewTop = 0;
  Object.defineProperties(field, {
    scrollHeight: { configurable: true, get: () => 1400 },
    clientHeight: { configurable: true, get: () => 400 },
    scrollTop: { configurable: true, get: () => editorTop, set: v => { editorTop = v; } },
  });
  field.style.paddingBottom = '350px';
  Object.defineProperties(doc.scrollingElement, {
    scrollHeight: { configurable: true, get: () => 600 },
    clientHeight: { configurable: true, get: () => 400 },
    scrollTop: { configurable: true, get: () => previewTop, set: v => { previewTop = v; } },
  });
  frame.dispatchEvent(new w.Event('load'));
  await new Promise(resolve => setTimeout(resolve, 160));
  // Simulate the asynchronous document scroll event fired by the browser after
  // the editor has moved the preview to its bottom (not a window scroll event).
  editorTop = 200;
  previewTop = 200;
  doc.dispatchEvent(new w.Event('scroll'));
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(editorTop, 200, 'preview scroll must not move the editor into its blank padding');
  editor.window.close();
});

test('display aligned math with trailing spaces on delimiter lines renders in preview and publication', async () => {
  const formula = String.raw`\begin{aligned}
\sum_{i=1}^{n} (i\times p)^2 &= \sum_{i=1}^{n} i^2 p^2 \\
&= p^2 \times \frac{n(n+1)(2n+1)}{6}
\end{aligned}`;
  const md = `前文\n\n$$  \n${formula}\n$$  \n\n后文`;
  const post = await hexo.post.render('aligned-math-test.md', { content: md });
  for (const doc of [preview(md), new JSDOM(render(md)).window.document, new JSDOM(post.content).window.document]) {
    assert.equal(doc.querySelectorAll('.katex-display').length, 1);
    assert.equal(doc.querySelectorAll('.katex-error').length, 0);
    assert.equal(doc.querySelector('annotation').textContent, formula);
    assert(doc.body.textContent.includes('前文'));
    assert(doc.body.textContent.includes('后文'));
  }
});

test('display delimiter normalization does not alter code or inline display math', () => {
  const preprocess = require('../lib/inline-math.cjs');
  const source = '```tex\n$$  \nx\n$$  \n```\n\n`$$  `\n\n行内 $$x$$  后文';
  assert.equal(preprocess(source), source);
});

test('preview inherits only a safe custom accent and updates without reloading', async () => {
  const root = dom.window.document.documentElement;
  root.style.setProperty('--accent', '#ff88aa');
  const doc = preview('[链接](https://example.com)');
  assert.equal(doc.documentElement.style.getPropertyValue('--accent'), '#ff88aa');
  assert(doc.querySelector('.article-content a'));
  root.style.setProperty('--accent', '#225588');
  assert(dom.window.MinxiPreview.patch(doc, { body: '[链接](https://example.com)' }));
  assert.equal(doc.documentElement.style.getPropertyValue('--accent'), '#225588');
  root.style.removeProperty('--accent');
  dom.window.MinxiPreview.enhance(doc);
  assert.equal(doc.documentElement.style.getPropertyValue('--accent'), '');
  root.style.setProperty('--accent', 'red; background:url(https://evil.test)');
  assert.equal(preview('内容').documentElement.style.getPropertyValue('--accent'), '');
  root.style.removeProperty('--accent');
});

test('inline writing edits the selected Markdown block and preserves the surrounding source', () => {
  const w = dom.window;
  const workspace = w.document.createElement('div'); workspace.dataset.mode = 'preview';
  const field = w.document.createElement('textarea');
  const frame = w.document.createElement('iframe');
  const addButton = w.document.createElement('button');
  w.document.body.append(workspace); workspace.append(field, frame, addButton);
  const source = '# 标题\n\n一段 **粗体**\n\n```js\na()\n```\n'; field.value = source;
  const doc = frame.contentDocument;
  doc.body.innerHTML = '<div class="article-content"></div>';
  doc.querySelector('.article-content').append(w.MinxiPreview.buildFragment({ body: source }));
  let finishes = 0;
  const editor = w.MinxiInlineEditor({ workspace, field, frame, addButton, onFinish: () => { finishes++; w.MinxiPreview.patch(doc, { body: field.value }); } });
  const paragraph = doc.querySelector('.article-content p'); paragraph.click();
  const inline = doc.querySelector('.inline-md-edit');
  assert.equal(inline.value, '一段 **粗体**');
  inline.value = '修改 $x$'; inline.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(field.value, '# 标题\n\n修改 $x$\n\n```js\na()\n```\n');
  inline.blur(); assert.equal(finishes, 1);
  assert(doc.querySelector('.katex'));
  addButton.click();
  const blank = doc.querySelector('.inline-md-edit'); assert(blank);
  blank.blur(); assert.equal(field.value, '# 标题\n\n修改 $x$\n\n```js\na()\n```\n', 'empty append does not modify source');
  addButton.click(); const next = doc.querySelector('.inline-md-edit');
  next.value = '新段落'; next.dispatchEvent(new w.Event('input', { bubbles: true })); next.blur();
  assert(field.value.endsWith('```\n\n新段落'));
  workspace.dataset.mode = 'split'; doc.querySelector('.article-content p').click();
  assert.equal(doc.querySelector('.inline-md-edit'), null);
  workspace.remove();
});

test('inline editing falls back to full source when math normalization changes line numbers', () => {
  const w = dom.window; const workspace = w.document.createElement('div'); workspace.dataset.mode = 'preview';
  const field = w.document.createElement('textarea'); const frame = w.document.createElement('iframe');
  workspace.append(field, frame); w.document.body.append(workspace);
  field.value = '多行 $a\n+b$ 公式\n\n下段';
  const doc = frame.contentDocument; doc.body.innerHTML = '<div class="article-content"></div>';
  doc.querySelector('.article-content').append(w.MinxiPreview.buildFragment({ body: field.value }));
  w.MinxiInlineEditor({ workspace, field, frame });
  doc.querySelector('.article-content p').click();
  assert.equal(doc.querySelector('.inline-md-edit').value, field.value);
  workspace.remove();
});

test('inline writing places the caret near the click and switches edited blocks on one click', () => {
  const w = dom.window, workspace = w.document.createElement('div'); workspace.dataset.mode = 'preview';
  const field = w.document.createElement('textarea'), frame = w.document.createElement('iframe');
  workspace.append(field, frame); w.document.body.append(workspace);
  field.value = '第一段 **粗体**\n\n第二段';
  const doc = frame.contentDocument; doc.body.innerHTML = '<div class="article-content"></div>';
  doc.querySelector('.article-content').append(w.MinxiPreview.buildFragment({ body: field.value }));
  w.MinxiInlineEditor({ workspace, field, frame, onFinish: () => w.MinxiPreview.patch(doc, { body: field.value }) });
  const first = doc.querySelector('.article-content p');
  const range = doc.createRange(); range.setStart(first.firstChild, 2); range.collapse(true);
  doc.caretRangeFromPoint = () => range;
  first.dispatchEvent(new w.MouseEvent('click', { bubbles: true, detail: 1 }));
  let inline = doc.querySelector('.inline-md-edit');
  assert.equal(inline.selectionStart, 2, 'click maps into Markdown instead of always jumping to end');
  inline.value = '第一段\n新增行'; inline.dispatchEvent(new w.Event('input', { bubbles: true }));
  const second = doc.querySelector('.article-content p');
  second.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, detail: 1 }));
  inline = doc.querySelector('.inline-md-edit');
  assert.equal(inline.value, '第二段', 'direct block switch follows changed source line numbers');
  inline.value = '修改二'; inline.dispatchEvent(new w.Event('input', { bubbles: true })); inline.blur();
  assert.equal(field.value, '第一段\n新增行\n\n修改二');
  workspace.remove();
});

test('inline writing supports shortcuts and list continuation without disrupting IME or code', () => {
  const w = dom.window, workspace = w.document.createElement('div'); workspace.dataset.mode = 'preview';
  const field = w.document.createElement('textarea'), frame = w.document.createElement('iframe');
  workspace.append(field, frame); w.document.body.append(workspace);
  field.value = '一段文字\n\n- [x] 完成\n\n```js\nconst x = 1;\n```';
  const doc = frame.contentDocument; doc.body.innerHTML = '<div class="article-content"></div>';
  doc.querySelector('.article-content').append(w.MinxiPreview.buildFragment({ body: field.value }));
  w.MinxiInlineEditor({ workspace, field, frame, onFinish: () => w.MinxiPreview.patch(doc, { body: field.value }) });
  doc.querySelector('.article-content p').click(); let inline = doc.querySelector('.inline-md-edit');
  inline.setSelectionRange(2, 4);
  const bold = new w.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, key: 'b' }); inline.dispatchEvent(bold);
  assert(bold.defaultPrevented); assert.equal(inline.value, '一段**文字**'); assert.equal(inline.value.slice(inline.selectionStart, inline.selectionEnd), '文字');
  inline.blur(); doc.querySelector('.article-content ul').click(); inline = doc.querySelector('.inline-md-edit');
  inline.setSelectionRange(inline.value.length, inline.value.length);
  const composition = new w.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', isComposing: true }); inline.dispatchEvent(composition);
  assert(!composition.defaultPrevented); assert.equal(inline.value, '- [x] 完成');
  const enter = new w.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }); inline.dispatchEvent(enter);
  assert(enter.defaultPrevented); assert.equal(inline.value, '- [x] 完成\n- [ ] '); inline.blur();
  doc.querySelector('.article-content pre').click(); inline = doc.querySelector('.inline-md-edit');
  const codeShortcut = new w.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, key: 'b' }); inline.dispatchEvent(codeShortcut);
  assert(!codeShortcut.defaultPrevented); assert.match(inline.value, /const x = 1/);
  workspace.remove();
});

test('preview hides an empty title and updates its visibility when the title changes', () => {
  const doc = new JSDOM(dom.window.MinxiPreview.document({ body: '正文' })).window.document;
  const heading = doc.querySelector('h1');
  assert.equal(heading.textContent, ''); assert.equal(heading.hidden, true);
  dom.window.MinxiPreview.patch(doc, { body: '正文', title: '我的标题' });
  assert.equal(heading.textContent, '我的标题'); assert.equal(heading.hidden, false);
  dom.window.MinxiPreview.patch(doc, { body: '正文', title: '' });
  assert.equal(heading.textContent, ''); assert.equal(heading.hidden, true);
});

test('admin LaTeX picker searches combinatorics and lazily loads more results', async () => {
  const editor = new JSDOM(await readFile('source/admin/index.html', 'utf8'), { url: 'https://preview.example/admin/', runScripts: 'outside-only' });
  const w = editor.window;
  try {
    w.scrollTo = () => {}; w.fetch = () => { throw new Error('must not fetch'); };
    w.eval(await readFile('source/admin/preview.js', 'utf8'));
    w.eval(await readFile('../desktop-editor/generated/js/latex-catalog.js', 'utf8'));
    w.eval(await readFile('source/admin/admin.js', 'utf8'));
    w.document.querySelector('#insert-latex-symbol').click();
    const grid = w.document.querySelector('#latex-symbol-grid');
    assert.equal(grid.querySelectorAll('.latex-symbol-card').length, 48);
    grid.dispatchEvent(new w.Event('scroll'));
    assert.equal(grid.querySelectorAll('.latex-symbol-card').length, 96);
    const search = w.document.querySelector('#latex-symbol-search');
    search.value = '第二类斯特林数'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
    const names = [...grid.querySelectorAll('.latex-symbol-name')].map(el => el.textContent);
    assert(names.includes('\\left\\{ {n \\atop k} \\right\\}'));
    assert(names.includes('S(n,k)'));
    assert.equal(grid.querySelectorAll('.katex-error').length, 0);
  } finally { editor.window.close(); }
});

test('admin uses lightweight web editor without local-only assets', async () => {
  const html = await readFile('source/admin/index.html', 'utf8');
  const editor = new JSDOM(html, { url: 'https://preview.example/admin/', runScripts: 'outside-only' });
  const w = editor.window, d = w.document;
  try {
    assert.equal(d.querySelector('[data-editor-mode="preview"]'), null);
    assert.equal(d.querySelector('script[src*="latex-catalog"]'), null);
    assert.equal(d.querySelector('script[src*="muya"]'), null);
    assert.equal(d.querySelector('script[src*="rich-editor"]'), null);
    w.scrollTo = () => {}; w.fetch = () => { throw new Error('must not fetch'); };
    w.eval(await readFile('source/admin/preview.js', 'utf8'));
    w.eval(await readFile('source/admin/admin.js', 'utf8'));
    d.querySelector('#insert-latex-symbol').click();
    const search = d.querySelector('#latex-symbol-search');
    search.value = '分数'; search.dispatchEvent(new w.Event('input'));
    assert(d.querySelector('.latex-symbol-card'));
    const toggle = d.querySelector('[data-editor-toggle-preview]');
    toggle.click(); assert.equal(d.querySelector('#writing-workspace').dataset.mode, 'render');
    assert.equal(toggle.textContent, '返回编辑');
    toggle.click(); assert.equal(d.querySelector('#writing-workspace').dataset.mode, 'split');
  } finally { editor.window.close(); }
});
