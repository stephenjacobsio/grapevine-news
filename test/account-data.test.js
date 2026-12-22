const { test } = require('node:test');
const assert = require('node:assert/strict');

const article = (url, title = 'Headline') => ({
  url, title, source: { id: 'bbc', name: 'BBC', url: 'https://bbc.com/' }
});

test('account reading items accept only safe article URLs and stable unique keys', async () => {
  const { normalizeList } = await import('../client/src/utils/account-data.mjs');
  const a = article('https://example.com/a');
  assert.deepEqual(normalizeList('bookmarks', [a, a, article('javascript:alert(1)')]).map(item => item.url), [a.url]);
  assert.deepEqual(normalizeList('favoritePublishers', ['bbc', 'bbc', '<script>', 'guardian']), ['bbc', 'guardian']);
  assert.equal(normalizeList('bookmarks', [{ ...a, urlToImage: 'javascript:alert(1)' }])[0].urlToImage, '');
});

test('account sync adds and removes individual records instead of replacing unrelated preferences', async () => {
  const { itemChanges, normalizeList } = await import('../client/src/utils/account-data.mjs');
  const before = normalizeList('bookmarks', [article('https://example.com/a'), article('https://example.com/b')]);
  const after = normalizeList('bookmarks', [article('https://example.com/c'), before[1]]);
  const changes = itemChanges('bookmarks', before, after);
  assert.deepEqual(changes.map(change => [change.key, Boolean(change.value)]), [
    ['https://example.com/c', true], ['https://example.com/a', false],
  ]);
});

test('history must describe a real HTTP article and retain a valid click timestamp', async () => {
  const { normalizeList, cloudRowsToReadingData } = await import('../client/src/utils/account-data.mjs');
  const older = { ...article('https://example.com/a'), readAt: '2026-12-20T20:00:00Z' };
  const recent = { ...article('https://example.com/b'), readAt: '2026-12-21T20:00:00Z' };
  assert.equal(normalizeList('history', [{ ...older, readAt: 'invalid' }]).length, 0);
  const rows = [older, recent].map(payload => ({ kind: 'history', item_key: payload.url, payload, updated_at: '2026-12-22T00:00:00Z' }));
  const roundTrip = cloudRowsToReadingData(rows);
  assert.deepEqual(roundTrip.history.map(item => item.url), [recent.url, older.url]);
});

test('guest import is scoped to the active user and ignores invalid data', async () => {
  const { guestImport, emptyReadingData, cloudRowsToReadingData } = await import('../client/src/utils/account-data.mjs');
  const guest = { ...emptyReadingData(),
    bookmarks: [article('https://example.com/a'), article('https://example.com/a')],
    favorites: ['health'],
    favoritePublishers: ['bbc'],
    history: [{ ...article('https://example.com/history'), readAt: '2026-12-22T01:00:00Z' }],
  };
  const rows = guestImport('user-a', guest, '2026-12-22T02:00:00Z');
  assert.equal(rows.length, 4);
  assert.ok(rows.every(row => row.user_id === 'user-a'));
  rows.push({ kind: 'bookmarks', item_key: 'invalid', payload: article('https://example.com/fake') });
  const data = cloudRowsToReadingData(rows);
  assert.deepEqual(data.bookmarks.map(item => item.url), ['https://example.com/a']);
  assert.deepEqual(data.favorites, ['health']);
  assert.deepEqual(data.favoritePublishers, ['bbc']);
  assert.deepEqual(data.history.map(item => item.url), ['https://example.com/history']);
});
