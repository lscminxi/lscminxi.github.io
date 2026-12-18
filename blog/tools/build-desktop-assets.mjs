import { build } from 'esbuild';
import { cp, mkdir, copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
await mkdir('../desktop-editor/generated/js', { recursive: true });
await import('./build-latex-catalog.mjs');
// MarkText's Muya editor, bundled locally; retain upstream license and font assets.
const muyaRoot = dirname(dirname(require.resolve('@muyajs/core')));
const muyaDest = '../desktop-editor/generated/vendor/muya';
await mkdir(muyaDest, { recursive: true });
await copyFile(join(muyaRoot, 'core.css'), join(muyaDest, 'core.css'));
await copyFile(join(muyaRoot, '..', 'LICENSE'), join(muyaDest, 'LICENSE.txt'));
await copyFile('client/MUYA-NOTICE.txt', join(muyaDest, 'NOTICE.txt'));
await cp(join(muyaRoot, 'assets'), join(muyaDest, 'assets'), { recursive: true });
await build({ entryPoints: ['client/muya-entry.js'], outfile: join(muyaDest, 'core.js'),
  bundle: true, minify: true, format: 'iife', platform: 'browser', loader: { '.png': 'dataurl' },
  target: ['es2020'], legalComments: 'eof' });
await build({ entryPoints: ['client/rich-editor.js'], outfile: '../desktop-editor/generated/js/rich-editor.js',
  bundle: true, minify: true, format: 'iife', platform: 'browser', target: ['es2020'] });
