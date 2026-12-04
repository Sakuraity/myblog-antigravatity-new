import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { remarkPreserveNoteBreaks } from './jike-note.mjs';

const markdown = await createMarkdownProcessor({ remarkPlugins: [remarkPreserveNoteBreaks] });
const render = async (body, collection = 'notes') => (await markdown.render(body, {
  fileURL: new URL(`../content/${collection}/gallery.md`, import.meta.url),
})).code;

test('note galleries preserve image order, originals, and intervening text', async () => {
  const html = await render([
    '第一行\n第二行',
    '![竖图](/portrait.webp)\n![横图](/landscape.webp)',
    '![第三张](/third.webp)',
    '这一段必须留在两组图之间。',
    '![第四张](/fourth.webp)\n![第五张](/fifth.webp)',
    '最后一段。',
  ].join('\n\n'));

  assert.match(html, /第一行<br>\n第二行/);
  assert.deepEqual([...html.matchAll(/<figure[^>]*data-count="(\d+)"/g)].map((match) => match[1]), ['3', '2']);
  assert.deepEqual([...html.matchAll(/<a href="([^"]+)"/g)].map((match) => match[1]), [
    '/portrait.webp', '/landscape.webp', '/third.webp', '/fourth.webp', '/fifth.webp',
  ]);
  assert.match(html, /aria-label="查看第 3 张图片，共 3 张"/);
  assert.match(html, /alt="竖图"/);
  assert.match(html, /<figcaption>3 张图片 · 点击放大<\/figcaption><\/figure>\s*<p>这一段必须留在两组图之间。<\/p>\s*<figure/);
  assert.match(html, /<\/figure>\s*<p>最后一段。<\/p>$/);
});

test('single images, inline images, and blog posts keep their original structure', async () => {
  assert.doesNotMatch(await render('![单图](/single.webp)'), /note-gallery/);
  assert.doesNotMatch(await render('文字 ![内嵌](/inline.webp)\n![另一张](/another.webp)'), /note-gallery/);
  const post = await render('![第一张](/one.webp)\n![第二张](/two.webp)', 'posts');
  assert.doesNotMatch(post, /note-gallery|<figure|<a /);
  assert.equal((post.match(/<img /g) ?? []).length, 2);
});
