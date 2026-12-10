// Derive searchable atomic commands from the installed KaTeX symbol registry.
// KaTeX is distributed under MIT; the bundled license is at /vendor/katex/LICENSE.txt.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import katex from 'katex';
const source = await readFile('node_modules/katex/src/symbols.ts', 'utf8');
const names = [...source.matchAll(/defineSymbol\(math,\s*\w+,\s*\w+,\s*(?:"(?:[^"\\]|\\.)*"|null),\s*"(\\\\[A-Za-z]+)"/g)].map((match) => JSON.parse(`"${match[1]}"`));
const templates = {
  '\\acute{}': '\\acute{a}', '\\breve{}': '\\breve{a}', '\\check{}': '\\check{a}', '\\ddot{}': '\\ddot{a}',
  '\\dot{}': '\\dot{a}', '\\grave{}': '\\grave{a}', '\\tilde{}': '\\tilde{a}', '\\widetilde{}': '\\widetilde{ab}',
  '\\overbrace{}': '\\overbrace{a+b}', '\\underbrace{}': '\\underbrace{a+b}', '\\overleftrightarrow{}': '\\overleftrightarrow{AB}',
  '\\underleftarrow{}': '\\underleftarrow{AB}', '\\underrightarrow{}': '\\underrightarrow{AB}',
  '\\mathbb{}': '\\mathbb{R}', '\\mathbf{}': '\\mathbf{x}', '\\mathcal{}': '\\mathcal{F}', '\\mathfrak{}': '\\mathfrak{g}',
  '\\mathsf{}': '\\mathsf{x}', '\\mathtt{}': '\\mathtt{x}', '\\mathrm{}': '\\mathrm{x}', '\\mathit{}': '\\mathit{x}',
  '\\text{}': '\\text{abc}', '\\textbf{}': '\\textbf{abc}', '\\textit{}': '\\textit{abc}',
  '\\boxed{}': '\\boxed{x}', '\\cancel{}': '\\cancel{x}', '\\bcancel{}': '\\bcancel{x}', '\\xcancel{}': '\\xcancel{x}',
  '\\overset{}{}': '\\overset{a}{b}', '\\underset{}{}': '\\underset{a}{b}', '\\stackrel{}{}': '\\stackrel{a}{b}',
  '\\operatorname{}': '\\operatorname{rank}', '\\pmod{}': '\\pmod{n}', '\\mod{}': '\\mod{n}',
  '\\begin{pmatrix} \\end{pmatrix}': '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',
  '\\begin{bmatrix} \\end{bmatrix}': '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}',
  '\\begin{vmatrix} \\end{vmatrix}': '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}',
  '\\begin{aligned} \\end{aligned}': '\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}',
};
const candidates = [...new Set(names)].map(command => ({ command, preview: command })).concat(Object.entries(templates).map(([command, preview]) => ({ command, preview })));
const catalog = candidates.filter(({ preview }) => { try { katex.renderToString(preview, { throwOnError: true, strict: 'ignore', trust: false }); return true; } catch { return false; } });
await mkdir('themes/minxi/source/js', { recursive: true });
await writeFile('themes/minxi/source/js/latex-catalog.js', `/* KaTeX symbol registry and supported templates; MIT license: /vendor/katex/LICENSE.txt */\nwindow.MinxiLatexCatalog=${JSON.stringify(catalog)};\n`);
console.log(`✓ ${catalog.length} renderable KaTeX search entries prepared.`);
