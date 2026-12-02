import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const bundle = await readFile('source/admin/admin-look.js', 'utf8');
async function setup({ stored, config, wallpaper } = {}) {
  const dom = new JSDOM('<!doctype html><html><body class="admin-body"><section class="panel"></section></body></html>', { url: 'https://example.test/admin/', runScripts: 'outside-only' });
  const w = dom.window;
  if (stored) w.localStorage.setItem('minxi.card-appearance', JSON.stringify(stored));
  if (wallpaper) w.localStorage.setItem('minxi.wallpaper', JSON.stringify(wallpaper));
  w.fetch = async () => ({ ok: true, json: async () => config || {} });
  w.eval(bundle);
  await new Promise(resolve => setTimeout(resolve, 20));
  return dom;
}
test('admin uses visitor appearance and wallpaper, applying updates across tabs', async () => {
  const dom = await setup({ stored: { cardTransparency: 45, cardBlur: 8, cardRadius: 18, accentColor: '#ff6699' }, wallpaper: { mode: 'custom', url: '/images/test.png', dim: 20, blur: 3 } });
  try {
    const w = dom.window, root = w.document.documentElement;
    assert.equal(root.style.getPropertyValue('--accent'), '#ff6699');
    assert.equal(root.style.getPropertyValue('--card-opacity'), '0.55');
    assert.equal(root.style.getPropertyValue('--card-blur'), '8px');
    assert.equal(root.style.getPropertyValue('--card-radius'), '18px');
    assert.equal(root.dataset.cardCustom, 'on');
    assert.equal(root.style.getPropertyValue('--wallpaper-image'), 'url("/images/test.png")');
    w.localStorage.setItem('minxi.card-appearance', JSON.stringify({ cardTransparency: 0, cardBlur: 0, cardRadius: 9, accentColor: '' }));
    w.dispatchEvent(new w.StorageEvent('storage', { key: 'minxi.card-appearance' }));
    assert.equal(root.style.getPropertyValue('--accent'), '');
    assert.equal(root.dataset.cardCustom, undefined);
  } finally { dom.window.close(); }
});
test('admin falls back to sanitized published settings without visitor overrides', async () => {
  const dom = await setup({ config: { cardTransparency: 50, cardBlur: 6, cardRadius: 14, accentColor: '#aabbcc', wallpaper: '/images/bg.png', wallpaperDim: 40 } });
  try {
    const root = dom.window.document.documentElement;
    assert.equal(root.style.getPropertyValue('--accent'), '#aabbcc');
    assert.equal(root.style.getPropertyValue('--card-opacity'), '0.5');
    assert.equal(root.style.getPropertyValue('--card-radius'), '14px');
    assert.equal(root.style.getPropertyValue('--wallpaper-image'), 'url("/images/bg.png")');
  } finally { dom.window.close(); }
});
test('admin stylesheet covers panels and controls without targeting preview sample', async () => {
  const css = await readFile('source/admin/admin.css', 'utf8');
  assert.match(css, /\.admin-body \.panel\s*\{[^}]*--card-radius[^}]*--card-opacity[^}]*--card-blur/);
  assert.match(css, /\.admin-body :is\(\.row, \.editor-guide, \.code-area, #post-preview\)/);
  assert.match(css, /\.admin-body \.btn\.primary:not\(\.danger\)/);
  assert.doesNotMatch(css.slice(css.indexOf('/* 后台卡片沿用')), /\.preview-card/);
});
