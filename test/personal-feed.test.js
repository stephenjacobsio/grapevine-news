const { test } = require('node:test');
const assert = require('node:assert/strict');
test('personal feed combines favored topics and publishers without duplicate URLs', async () => {
  const { personalRequests, combinePersonalFeeds } = await import('../client/src/utils/personal-feed.mjs');
  assert.deepEqual(personalRequests(['science'], ['bbc']), [{category:'general',source:'all'},{category:'science',source:'all'},{category:'general',source:'bbc'}]);
  const item = (url,id) => ({url, source:{id},publishedAt:'2026-12-21'});
  const result = combinePersonalFeeds([{category:'general',data:{articles:[item('https://example.com/a','bbc'),item('https://example.com/b','other')]}},{category:'science',data:{articles:[item('https://example.com/a','bbc'),item('https://example.com/c','other')]}}],['science'],['bbc']);
  assert.deepEqual(result.articles.map(a=>a.url), ['https://example.com/a','https://example.com/c','https://example.com/b']);
});
test('history records explicitly opened links most recently first, without duplicates', async () => {
  const { recordArticleOpen } = await import('../client/src/utils/personal-feed.mjs');
  const now = new Date('2026-12-21T10:00:00Z');
  const article = {url:'https://example.com',title:'News'};
  assert.deepEqual(recordArticleOpen([{...article,readAt:'earlier'}],article,now),[{...article,readAt:now.toISOString()}]);
  assert.equal(recordArticleOpen([], {url:'javascript:alert(1)'}, now).length,0);
});
