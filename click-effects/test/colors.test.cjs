'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DEFAULT_COLOR, DEFAULT_MODE, normalizeColor, normalizeMode } = require('../colors.cjs');
const { createHash } = require('node:crypto');

test('default matches the website theme and color validation rejects malformed values', () => {
  assert.equal(DEFAULT_COLOR, '#4ca7ff');
  assert.equal(DEFAULT_MODE, 'relative-oklch');
  assert.equal(normalizeMode('hue-only'), 'hue-only');
  assert.equal(normalizeMode('relative-oklch'), 'relative-oklch');
  assert.equal(normalizeMode('invalid'), null);
  assert.equal(normalizeColor('#AB12EF'), '#ab12ef');
  for (const invalid of ['', '#abc', '#gg0000', 'javascript:alert(1)', null, 123, '#12345678']) assert.equal(normalizeColor(invalid), null);
  const overlay = fs.readFileSync(path.join(__dirname, '../src/overlay.js'), 'utf8');
  assert(overlay.includes(`themeColor: '${DEFAULT_COLOR}'`));
  assert.match(overlay, /onColor\(color => effect\.setThemeColor\(color\)\)/);
  assert.match(overlay, /onColorMode\(mode => effect\.setThemeColorMode\(mode\)\)/);
});

test('settings UI applies custom colors and resets without making network requests', async () => {
  const makeElement = (value = '') => ({ value, textContent: '', dataset: {}, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } });
  const picker = makeElement('#4ca7ff'), hex = makeElement('#4ca7ff'), status = makeElement();
  const apply = makeElement(), reset = makeElement(), preset = makeElement(), mode = makeElement('relative-oklch'); preset.dataset.color = '#ffa8d5';
  const nodes = { '#color-picker': picker, '#color-hex': hex, '#status': status, '#apply-color': apply, '#reset-color': reset, '#color-mode': mode };
  const document = { querySelector: key => nodes[key], querySelectorAll: () => [preset] };
  const writes = [];
  const modes = [];
  const window = { colorSettings: { get: async () => '#8accee', set: async color => { writes.push(color); }, getMode: async () => 'relative-oklch', setMode: async value => { modes.push(value); } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8'), { window, document, setTimeout, clearTimeout });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(picker.value, '#8accee'); assert.equal(hex.value, '#8ACCEE');
  hex.value = '#BAD'; apply.listeners.click();
  assert.match(status.textContent, /有效/); assert.equal(writes.length, 0);
  hex.value = '#aabbcc'; apply.listeners.click(); await Promise.resolve();
  assert.equal(writes.at(-1), '#aabbcc'); assert.equal(picker.value, '#aabbcc');
  preset.listeners.click(); await Promise.resolve(); assert.equal(writes.at(-1), '#ffa8d5');
  reset.listeners.click(); await Promise.resolve(); assert.equal(writes.at(-1), DEFAULT_COLOR);
  assert.equal(mode.value, DEFAULT_MODE); mode.value = 'hue-only'; await mode.listeners.change(); assert.equal(modes.at(-1), 'hue-only');
});


test('desktop uses the exact upstream uncapped renderer while the website retains its cap', () => {
  const root = path.join(__dirname, '..');
  const desktop = fs.readFileSync(path.join(root, 'ui/vendor/ba-click-fx.js'));
  assert.equal(createHash('sha256').update(desktop).digest('hex'), '449b3f44b453b5e2f9699956af61bba4e56ade15b7616ce296a18649a32fdf3d');
  assert(!desktop.toString().includes('_siteNextFrame'));
  assert(fs.readFileSync(path.join(root, '../blog/themes/minxi/source/vendor/ba-click-fx/ba-click-fx.js'), 'utf8').includes('_siteNextFrame'));
});
