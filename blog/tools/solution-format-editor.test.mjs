import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const bundle = await readFile('source/js/solution-format.js', 'utf8');
for (const id of ['f-body', 'public-f-body']) {
  test(`formats and safely undoes ${id} without uploading`, async () => {
    const dom = new JSDOM(`<textarea id="${id}"></textarea><button data-format-solution="${id}" data-format-status="status" data-format-undo="undo"></button><button id="undo" hidden></button><span id="status"></span>`, { url: 'https://example.test', runScripts: 'outside-only' });
    const w = dom.window, d = w.document, textarea = d.getElementById(id);
    w.fetch = () => { throw new Error('unexpected network'); };
    let changes = 0; textarea.addEventListener('input', () => changes++);
    w.eval(bundle);
    d.dispatchEvent(new w.Event('DOMContentLoaded'));
    const input = '这是一道题,求$gcd(a,b)$。\n\n```cpp\nint  x=1;\n```';
    textarea.value = input;
    d.querySelector('[data-format-solution]').click();
    await new Promise(r => setTimeout(r, 50));
    assert.match(textarea.value, /\\gcd/);
    assert.match(textarea.value, /int  x=1;/);
    assert.ok(changes > 0);
    assert.equal(d.getElementById('undo').hidden, false);
    d.getElementById('undo').click();
    assert.equal(textarea.value, input);
    assert.equal(d.getElementById('undo').hidden, true);
    dom.window.close();
  });
}
