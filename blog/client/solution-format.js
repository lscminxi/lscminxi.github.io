// Formatter pipeline from Solution Formatter (Imken Luo, MIT); see vendor/solution-formatter/LICENSE.
import { remark } from 'remark';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import remarkStringify from 'remark-stringify';
import remarkLfmFmt from '../vendor/solution-formatter/packages/remark-lfm-fmt/index.js';
import remarkMathLfmmod from '../vendor/solution-formatter/packages/remark-math-lfmmod/index.js';

const DEFAULT_RULES = ['fn/gcd', 'fn/min', 'fn/max', 'fn/log', 'fn/lca', 'fn/lcm', 'fn/mex', 'sym/double-arrow-implies', 'sym/arrow-left-gets', 'sym/arrow-right-to', 'sym/not-equal', 'sym/greater-equal', 'sym/less-equal'];
export async function formatSolution(source) {
  const processor = remark().use(remarkMath, { singleDollarTextMath: true }).use(remarkGfm)
    .use(remarkMathLfmmod).use(remarkLfmFmt, { fwPunctuation: true, enabledRules: { math: DEFAULT_RULES } })
    .use(remarkStringify, { bullet: '-', rule: '-' }).use(remarkDirective);
  return String(await processor.process(source));
}
function init() {
  for (const button of document.querySelectorAll('[data-format-solution]')) {
    const editor = document.getElementById(button.dataset.formatSolution);
    const status = document.getElementById(button.dataset.formatStatus);
    const undo = document.getElementById(button.dataset.formatUndo);
    if (!editor || !status || !undo) continue;
    let previous = null;
    let formatted = null;
    const say = text => { status.textContent = text; };
    const replace = text => {
      editor.focus();
      editor.select();
      let applied = false;
      try { applied = document.execCommand('insertText', false, text); } catch { /* fallback below */ }
      if (!applied) {
        editor.setRangeText(text, 0, editor.value.length, 'end');
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };
    button.addEventListener('click', async () => {
      const original = editor.value;
      if (!original.trim()) { say('正文为空，无需格式化。'); return; }
      button.disabled = true;
      say('正在格式化…');
      try {
        const result = await formatSolution(original);
        if (editor.value !== original) { say('正文已修改，未覆盖；请重新格式化。'); return; }
        if (result === original) { say('格式无需更改。'); return; }
        replace(result);
        previous = original;
        formatted = result;
        undo.hidden = false;
        say('格式化完成，可撤销。');
      } catch (error) {
        console.error('题解格式化失败', error);
        say('格式化失败，正文未更改。');
      } finally { button.disabled = false; }
    });
    undo.addEventListener('click', () => {
      if (previous === null) return;
      if (editor.value !== formatted && !window.confirm('格式化后正文已有改动，撤销会丢失这些改动。继续吗？')) return;
      replace(previous);
      previous = formatted = null;
      undo.hidden = true;
      say('已撤销格式化。');
    });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
