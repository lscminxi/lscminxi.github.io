import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

test('pointer effects default on, are local, and honor the toggle', async () => {
  const dom = new JSDOM('<input id="pointer-effects-enabled" type="checkbox">', { url: 'https://example.test', runScripts: 'outside-only' });
  const w = dom.window;
  w.eval(await readFile('themes/minxi/source/js/pointer-effects.js', 'utf8'));
  const toggle = w.document.querySelector('input');
  assert(toggle.checked);
  function fire() { const event = new w.MouseEvent('pointerdown', { bubbles: true, clientX: 30, clientY: 40 }); Object.defineProperty(event, 'isPrimary', { value: true }); w.document.dispatchEvent(event); }
  fire(); assert.equal(w.document.querySelectorAll('.minxi-pointer-spark').length, 1);
  toggle.checked = false; toggle.dispatchEvent(new w.Event('change')); fire();
  assert.equal(w.localStorage.getItem('minxi.pointer-effects'), 'off');
  assert.equal(w.document.querySelectorAll('.minxi-pointer-spark').length, 1);
  dom.window.close();
});
