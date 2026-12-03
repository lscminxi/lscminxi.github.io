import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('custom accent and glass include the requested elements while Accepted stays green', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  assert.match(css, /\.floating-tag, \.floating-tag > span\s*\{\s*color:\s*#5ce0c4/);
  assert.match(css, /html\[data-theme="light"\] \.floating-tag, html\[data-theme="light"\] \.floating-tag > span\s*\{\s*color:\s*#0f7a6a/);
  assert.match(css, /\.filter\.active, html\[data-theme="light"\] \.filter\.active\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--accent\)/);
  assert.match(css, /html\[data-card-custom="on"\] :is\(\.post-tags a, \.tag-cloud a, \.code-window\)\s*\{[^}]*backdrop-filter:\s*blur\(var\(--card-blur\)\)/);
  assert.match(css, /html\[data-card-custom="on"\] \.code-window :is\(\.window-bar, \.window-bottom\)\s*\{[^}]*var\(--card-opacity\)/);
});

test('button and tag interaction styles use accent tokens and override light theme colors', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  assert.match(css, /--control-accent-bg:\s*color-mix\(in srgb, var\(--accent\)/);
  const overrides = css.slice(css.indexOf('/* 交互控件的强调色统一走'));
  assert.match(overrides, /:is\(html, html\[data-theme\]\) \.btn\.primary:not\(\.danger\)/);
  assert.match(overrides, /\.preview-modes \.btn\[aria-pressed="true"\]:not\(\.danger\)\s*\{[^}]*border-color:\s*var\(--accent\);[^}]*background:\s*var\(--control-accent-bg\)/);
  assert.match(overrides, /\.editor-page \.preview-modes \.btn\[aria-pressed="true"\]:not\(\.danger\)\s*\{\s*background:\s*var\(--control-accent-bg\)/);
  assert.match(overrides, /:is\(\.tag-cloud a, \.post-tags a\):is\(:hover, :focus-visible\)\s*\{[^}]*border-color:\s*var\(--accent\);[^}]*color:\s*var\(--accent\)/);
  assert.match(overrides, /\.taxonomy-option\.selected\s*\{[^}]*background:\s*var\(--control-accent-bg\)/);
  assert.match(css, /\.btn\.danger\s*\{[^}]*color:\s*#f0a3a8/);
});

test('selection and admin badges derive from the active accent', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  const admin = await readFile('source/admin/admin.css', 'utf8');
  assert.match(css, /::selection\s*\{\s*background:\s*color-mix\(in srgb, var\(--accent\)/);
  assert.match(css, /html\[data-theme="light"\] ::selection\s*\{\s*background:\s*color-mix\(in srgb, var\(--accent\)/);
  assert.match(admin, /:is\(\.taxonomy-chip, \.chip\.ok, \.count, \.admin-user\)\s*\{[^}]*var\(--accent\)/);
  assert.match(admin, /\.admin-body \.taxonomy-chip\s*\{[^}]*var\(--control-accent-bg\)/);
  assert.match(admin, /\.chip\.err\s*\{[^}]*#f0a3a8/);
});

test('wallpaper URL and primary controls follow the accent in both themes', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  assert.match(css, /\.wallpaper-custom-row\s*\{[^}]*border:\s*1px solid var\(--accent\)/);
  assert.match(css, /\.wallpaper-custom-row button\s*\{[^}]*border:\s*1px solid var\(--accent\);[^}]*background:\s*var\(--control-accent-bg\);[^}]*color:\s*var\(--accent\)/);
  assert.match(css, /\.wallpaper-actions \.wallpaper-primary\s*\{[^}]*border-color:\s*var\(--accent\);[^}]*background:\s*var\(--control-accent-bg\);[^}]*color:\s*var\(--accent\)/);
  assert.match(css, /html\[data-theme="light"\] \.wallpaper-actions \.wallpaper-primary\s*\{[^}]*color:\s*var\(--accent\)/);
  assert.doesNotMatch(css, /html\[data-theme="light"\] \.wallpaper-custom-row(?: button)?\s*\{/);
});

test('back to top button follows the active accent in both themes', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  assert.match(css, /\.back-top\s*\{[^}]*background:\s*var\(--control-accent-bg\);[^}]*border:\s*1px solid var\(--accent\);[^}]*color:\s*var\(--accent\)/);
  assert.match(css, /\.back-top:hover\s*\{[^}]*var\(--control-accent-hover\)/);
  assert.match(css, /\.back-top:focus-visible\s*\{[^}]*var\(--accent\)/);
  assert.doesNotMatch(css, /html\[data-theme="light"\] \.back-top\s*\{/);
});

test('tag tiles and theme toggle use the accent for hover and keyboard focus in both themes', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  assert.match(css, /\.tag-tile:hover,\s*\.tag-tile:focus-visible\s*\{[^}]*border-color:\s*var\(--accent\)/);
  assert.match(css, /\.tag-tile:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/);
  assert.doesNotMatch(css, /html\[data-theme="light"\] \.tag-tile:hover\s*\{/);
  assert.match(css, /\.theme-toggle:hover,\s*\.theme-toggle:focus-visible\s*\{[^}]*color:\s*var\(--accent\);[^}]*border-color:\s*var\(--accent\)/);
  assert.doesNotMatch(css, /html\[data-theme="light"\] \.theme-toggle:hover\s*\{/);
});

test('wallpaper brightness is controlled only by the selected dim value', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  assert.match(css, /html\[data-wallpaper="on"\] body::after\s*\{\s*background:\s*rgba\(var\(--veil-rgb\), var\(--wallpaper-veil, 0\.62\)\)/);
  assert.doesNotMatch(css, /--veil-(?:max|vignette)/);
  assert.doesNotMatch(css, /html\[data-theme="light"\]\[data-wallpaper="on"\] body::after/);
  assert.doesNotMatch(css, /:is\(html, html\[data-card-custom="on"\]\) :is\(\.post-card/);
  assert.match(css, /html\[data-card-custom="on"\] :is\(\.post-card, \.profile-card, \.tag-tile, \.toolbox-card\)\s*\{[^}]*var\(--card-opacity\)[^}]*var\(--card-blur\)/);
});

test('admin editor controls and preview support custom transparency', async () => {
  const admin = await readFile('source/admin/admin.css', 'utf8');
  const preview = await readFile('client/preview.js', 'utf8');
  assert.match(admin, /html\[data-card-custom="on"\] \.admin-body :is\(\.field input[^}]*\.field select, \.taxonomy-control, \.body-tools \.small-select\)\s*\{[^}]*var\(--card-opacity\)[^}]*var\(--card-blur\)/);
  assert.match(admin, /html\[data-card-custom="on"\] \.admin-body :is\(\.body-tools, \.pin-field, \.visibility-field\) \.preview-modes \.btn\[aria-pressed="true"\]:not\(\.danger\)\s*\{[^}]*var\(--card-opacity\)/);
  assert.match(admin, /html\[data-card-custom="on"\] \.admin-body :is\(\.row, \.editor-guide, \.code-area, #post-preview\)\s*\{[^}]*var\(--card-opacity\)/);
  assert.match(preview, /html,body\{background:transparent\}/);
});
