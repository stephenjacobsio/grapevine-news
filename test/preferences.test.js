const { test } = require('node:test');
const assert = require('node:assert/strict');
test('bookmarks are keyed by article link and toggle without mutating previous records', async () => {
  const { toggleBookmark } = await import('../client/src/utils/preferences.mjs');
  const a = { url: 'https://example.com/a', title: 'Test' };
  const b = { url: 'https://example.com/b', title: 'Other' };
  const initial = [b];
  const saved = toggleBookmark(initial, a);
  assert.deepEqual(saved, [a, b]);
  assert.deepEqual(initial, [b]);
  assert.deepEqual(toggleBookmark(saved, a), [b]);
});
test('favorite categories can be pinned and unpinned', async () => {
  const { toggleFavorite } = await import('../client/src/utils/preferences.mjs');
  assert.deepEqual(toggleFavorite(['health'], 'technology'), ['health', 'technology']);
  assert.deepEqual(toggleFavorite(['technology'], 'technology'), []);
});
