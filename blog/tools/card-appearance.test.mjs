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
