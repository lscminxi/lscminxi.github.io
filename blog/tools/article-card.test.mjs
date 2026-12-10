import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

test('every generated post puts its title and unmodified body in one reading card', async () => {
  const paths = JSON.parse(await readFile('../.blog-output.json', 'utf8'));
  let count = 0;
  for (const path of paths.filter(p => /^\d{4}\/\d{2}\/\d{2}\/.*\/index\.html$/.test(p))) {
    const exported = new JSDOM(await readFile(`../${path}`, 'utf8')).window.document;
    const doc = new JSDOM(await readFile(`public/${path}`, 'utf8')).window.document;
    assert(exported.querySelector('article.full-post > .article-reading-card > .article-content'), `Pages export: ${path}`);
    const post = doc.querySelector('article.full-post');
    if (!post) continue;
    count++;
    const card = post.querySelector(':scope > .article-reading-card');
    assert(card, path);
    assert(card.querySelector(':scope > header.article-heading h1'), path);
    assert(card.querySelector(':scope > .article-content'), path);
    assert(post.querySelector(':scope > .article-bottom'), 'tags remain outside the reading card');
    assert(post.querySelector(':scope > .comments'), 'comments remain outside the reading card');
    assert.equal(card.querySelectorAll('.article-content').length, 1);
  }
  assert(count > 0, 'at least one published article was tested');
});

test('reading card uses shared appearance tokens without making text transparent', async () => {
  const css = await readFile('themes/minxi/source/css/main.css', 'utf8');
  const rule = /\.article-reading-card\s*\{([^}]*)\}/.exec(css)?.[1];
  assert(rule);
  assert.match(rule, /background:\s*color-mix\(in srgb, var\(--panel\) calc\(var\(--card-opacity, 1\) \* 100%\), transparent\)/);
  assert.match(rule, /border-radius:\s*var\(--card-radius, 9px\)/);
  assert.match(rule, /backdrop-filter:\s*blur\(var\(--card-blur, 0px\)\)/);
  assert.doesNotMatch(rule, /(?:^|;)\s*opacity\s*:/);
  assert.match(css, /@media\s*\(max-width:\s*540px\)\s*\{\s*\.article-reading-card/);
});
