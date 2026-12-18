await import('./build-latex-catalog.mjs');
import { build } from 'esbuild';
import { cp, mkdir, copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const katexRoot = dirname(require.resolve('katex/package.json'));
const dest = 'source/vendor/katex';
await mkdir(dest, { recursive: true });
await copyFile(join(katexRoot, 'dist/katex.min.css'), join(dest, 'katex.min.css'));
await copyFile(join(katexRoot, 'LICENSE'), join(dest, 'LICENSE.txt'));
await cp(join(katexRoot, 'dist/fonts'), join(dest, 'fonts'), { recursive: true });
await build({
  entryPoints: ['client/preview.js'], outfile: 'source/admin/preview.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// MarkText's Muya editor, bundled locally; retain upstream license and font assets.
const muyaRoot = dirname(dirname(require.resolve('@muyajs/core')));
const muyaDest = 'themes/minxi/source/vendor/muya';
await mkdir(muyaDest, { recursive: true });
await copyFile(join(muyaRoot, 'core.css'), join(muyaDest, 'core.css'));
await copyFile(join(muyaRoot, '..', 'LICENSE'), join(muyaDest, 'LICENSE.txt'));
await copyFile('client/MUYA-NOTICE.txt', join(muyaDest, 'NOTICE.txt'));
await cp(join(muyaRoot, 'assets'), join(muyaDest, 'assets'), { recursive: true });
await build({ entryPoints: ['client/muya-entry.js'], outfile: join(muyaDest, 'core.js'),
  bundle: true, minify: true, format: 'iife', platform: 'browser', loader: { '.png': 'dataurl' },
  target: ['es2020'], legalComments: 'eof' });
await build({ entryPoints: ['client/rich-editor.js'], outfile: 'themes/minxi/source/js/rich-editor.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser', target: ['es2020'] });
// 外观模块：后台表单与前台渲染共用 lib/appearance.cjs 的同一套校验规则。
await build({
  entryPoints: ['client/appearance.js'], outfile: 'source/admin/appearance.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 访客端背景选择器：在 <head> 中同步加载，先应用访客已选的背景，再接线对话框。
// 与后台共用 lib/appearance.cjs，地址校验规则完全一致。
await build({
  entryPoints: ['client/wallpaper.js'], outfile: 'themes/minxi/source/js/wallpaper.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 后台从公开配置和本机访客设置读取卡片外观及背景。
await build({
  entryPoints: ['client/admin-look.js'], outfile: 'source/admin/admin-look.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 访客端主题：同样在 <head> 中同步加载，先把 data-theme 写好再解析样式表。
await build({
  entryPoints: ['client/theme.js'], outfile: 'themes/minxi/source/js/theme.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 访客 GitHub OAuth 登录 + 评论/点赞（client/auth.js）。
await build({
  entryPoints: ['client/auth.js'], outfile: 'themes/minxi/source/js/auth.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// Self-hosted ba-click-fx plus the site adapter: a single minified request.
await build({
  entryPoints: ['client/pointer-effects-entry.js'], outfile: 'themes/minxi/source/js/pointer-effects-bundle.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 函数图像交互：拖动平移、缩放、坐标/交点读数（client/plot.js）。
await build({
  entryPoints: ['client/plot.js'], outfile: 'themes/minxi/source/js/plot.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 公开 Markdown 编辑器：所有人可用，保存仅在本地（依赖 window.MinpiPreview，需在 preview.js 之后加载）。
await build({
  entryPoints: ['client/editor.js'], outfile: 'themes/minxi/source/js/editor.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
// 一键题解格式化器：与独立工具相同的默认规则，本地执行。
await build({
  entryPoints: ['client/solution-format.js'], outfile: 'source/js/solution-format.js',
  alias: { pangu: 'pangu/browser' },
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  target: ['es2020'], legalComments: 'eof',
});
console.log('✓ Local KaTeX fonts/CSS, safe Markdown preview, appearance, wallpaper, theme, plot and public editor bundles prepared.');
