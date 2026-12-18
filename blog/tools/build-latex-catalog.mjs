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

// Combinatorics templates: Stirling bracket notation uses ordinary KaTeX
// primitives (there is no universal built-in \\stirling command).
const combinatorics = [
  { command: '\\binom{}{}', preview: '\\binom{n}{k}', aliases: ['组合数', '二项式系数', '组合', 'binomial', 'choose', 'combination'] },
  { command: '\\dbinom{}{}', preview: '\\dbinom{n}{k}', aliases: ['大组合数', '显示二项式系数', '二项式', 'binomial'] },
  { command: '\\tbinom{}{}', preview: '\\tbinom{n}{k}', aliases: ['行内组合数', '小组合数', '二项式', 'binomial'] },
  { command: '\\binom{}{,}', insert: '\\binom{}{{},{}}', preview: '\\binom{n}{k_1,k_2,\\ldots,k_r}', aliases: ['多项式系数', '多重组合数', 'multinomial'] },
  { command: '\\genfrac{(}{)}{0pt}{}{}{}', preview: '\\genfrac{(}{)}{0pt}{}{n}{k}', cursorAfter: '\\genfrac{(}{)}{0pt}{}\u007b', aliases: ['广义分式', '广义二项式系数', 'genfrac', 'binomial'] },
  { command: '\\begin{bmatrix} n \\\\ k \\end{bmatrix}_q', insert: '\\begin{bmatrix}{}\\\\{}\\end{bmatrix}_q', preview: '\\begin{bmatrix}n\\\\k\\end{bmatrix}_q', aliases: ['高斯二项式系数', 'q二项式系数', 'q组合数', 'gaussian binomial', 'q binomial'] },
  { command: 'n!', preview: 'n!', aliases: ['阶乘', 'factorial'] },
  { command: 'n!!', preview: 'n!!', aliases: ['双阶乘', 'double factorial'] },
  { command: '\\left[ {n \\atop k} \\right]', insert: '\\left[{{} \\atop {}}\\right]', preview: '\\left[{n \\atop k}\\right]', aliases: ['第一类斯特林数', '无符号第一类斯特林数', '斯特林数', 'stirling', 'stirling first', 'stirling1', 'stirling cycle'] },
  { command: '\\left\\{ {n \\atop k} \\right\\}', insert: '\\left\\{{{} \\atop {}}\\right\\}', preview: '\\left\\{{n \\atop k}\\right\\}', aliases: ['第二类斯特林数', '斯特林数', 'stirling', 'stirling second', 'stirling2', 'stirling partition'] },
  { command: 's(n,k)', preview: 's(n,k)', aliases: ['有符号第一类斯特林数', '第一类斯特林数', 'signed stirling', 'stirling1'] },
  { command: 'c(n,k)', preview: 'c(n,k)', aliases: ['无符号第一类斯特林数', '第一类斯特林数', 'unsigned stirling', 'stirling1'] },
  { command: 'S(n,k)', preview: 'S(n,k)', aliases: ['第二类斯特林数', 'stirling', 'stirling2'] },
  { command: 'B_n', preview: 'B_n', aliases: ['贝尔数', '贝尔', 'bell number', 'bell'] },
  { command: 'p(n)', preview: 'p(n)', aliases: ['整数拆分数', '分拆数', '划分数', 'partition number'] },
  { command: '(x)_n', preview: '(x)_n', aliases: ['下降阶乘', '降阶乘', 'falling factorial', 'pochhammer'] },
  { command: 'x^{\\overline{n}}', preview: 'x^{\\overline{n}}', aliases: ['上升阶乘', '升阶乘', 'rising factorial', 'pochhammer'] },
].map(item => ({ ...item, category: 'combinatorics' }));
const candidates = combinatorics.concat([...new Set(names)].map(command => ({ command, preview: command })).concat(Object.entries(templates).map(([command, preview]) => ({ command, preview }))));
const catalog = candidates.filter(({ preview }) => { try { katex.renderToString(preview, { throwOnError: true, strict: 'ignore', trust: false }); return true; } catch { return false; } });
await mkdir('../desktop-editor/generated/js', { recursive: true });
await writeFile('../desktop-editor/generated/js/latex-catalog.js', `/* KaTeX symbol registry and supported templates; MIT license: /vendor/katex/LICENSE.txt */\nwindow.MinxiLatexCatalog=${JSON.stringify(catalog)};\n`);
console.log(`✓ ${catalog.length} renderable KaTeX search entries prepared.`);
