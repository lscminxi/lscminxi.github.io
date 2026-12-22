'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DEFAULT_COLOR, normalizeColor } = require('../colors.cjs');

test('default is light cyan-blue and color validation rejects malformed values', () => {
  assert.equal(DEFAULT_COLOR, '#5cecff');
  assert.equal(normalizeColor('#AB12EF'), '#ab12ef');
  for (const invalid of ['', '#abc', '#gg0000', 'javascript:alert(1)', null, 123, '#12345678']) assert.equal(normalizeColor(invalid), null);
  const overlay = fs.readFileSync(path.join(__dirname, '../src/overlay.js'), 'utf8');
  assert(overlay.includes(`themeColor: '${DEFAULT_COLOR}'`));
  assert.match(overlay, /onColor\(color => effect\.setThemeColor\(color\)\)/);
});

test('settings UI applies custom colors and resets without making network requests', async () => {
  const makeElement = (value = '') => ({ value, textContent: '', dataset: {}, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } });
  const picker = makeElement('#5cecff'), hex = makeElement('#5cecff'), status = makeElement();
  const apply = makeElement(), reset = makeElement(), preset = makeElement(); preset.dataset.color = '#ffa8d5';
  const nodes = { '#color-picker': picker, '#color-hex': hex, '#status': status, '#apply-color': apply, '#reset-color': reset };
  const document = { querySelector: key => nodes[key], querySelectorAll: () => [preset] };
  const writes = [];
  const window = { colorSettings: { get: async () => '#8accee', set: async color => { writes.push(color); } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8'), { window, document, setTimeout, clearTimeout });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(picker.value, '#8accee'); assert.equal(hex.value, '#8ACCEE');
  hex.value = '#BAD'; apply.listeners.click();
  assert.match(status.textContent, /有效/); assert.equal(writes.length, 0);
  hex.value = '#aabbcc'; apply.listeners.click(); await Promise.resolve();
  assert.equal(writes.at(-1), '#aabbcc'); assert.equal(picker.value, '#aabbcc');
  preset.listeners.click(); await Promise.resolve(); assert.equal(writes.at(-1), '#ffa8d5');
  reset.listeners.click(); await Promise.resolve(); assert.equal(writes.at(-1), DEFAULT_COLOR);
});
