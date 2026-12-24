const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { safeUrl, getNews, rssArticle } = require('../services/news');
const { weatherLabel } = require('../services/weather');

test('external links are restricted to HTTP(S)', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('https://example.com/story'), 'https://example.com/story');
});

test('RSS cards retain safe publisher-provided thumbnails', () => {
  const item = { title: 'Headline', link: 'https://example.com/story', thumbnail: [{ $: { url: 'https://example.com/thumbnail.jpg' } }] };
  assert.equal(rssArticle(item, 'general').urlToImage, 'https://example.com/thumbnail.jpg');
  assert.equal(rssArticle({ ...item, thumbnail: [] }, 'general').urlToImage, '');
  assert.equal(rssArticle({ ...item, thumbnail: [{ $: { url: 'javascript:alert(1)' } }] }, 'general').urlToImage, '');
});

test('unknown feed category is rejected before requesting the network', async () => {
  await assert.rejects(getNews({ category: 'not-a-category' }), RangeError);
});

test('weather code mapping', () => {
  assert.equal(weatherLabel(0), 'Clear');
  assert.equal(weatherLabel(95), 'Thunderstorms');
});

test('API routes validate inputs, pass parameters, and surface upstream failures', async (t) => {
  const calls = [];
  const app = createApp({
    news: async ({ category, query, source }) => {
      calls.push([category, query, source]);
      if (category === 'fail') throw Error('private upstream error');
      if (category === 'invalid') throw RangeError('Unknown category');
      return { articles: [{ title: 'Test article', source: { name: 'Test' }, url: 'https://example.com/article' }], sources: [], stale: false, unavailableSources: [] };
    },
    weather: async (latitude, longitude) => ({ latitude, longitude, daily: [] }),
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const headlines = await fetch(base + '/api/news');
  assert.equal(headlines.status, 200);
  assert.equal(headlines.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headlines.headers.get('x-frame-options'), 'DENY');
  assert.equal(headlines.headers.get('referrer-policy'), 'no-referrer');
  assert.match(headlines.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(headlines.headers.get('x-powered-by'), null);
  assert.equal((await headlines.json()).articles[0].title, 'Test article');
  assert.equal((await fetch(base + '/api/news/category?category=technology')).status, 200);
  assert.equal((await fetch(base + '/api/news/search?queryString=C%23%20and%20.NET')).status, 200);
  assert.deepEqual(calls, [['general', '', 'all'], ['technology', '', 'all'], ['general', 'C# and .NET', 'all']]);
  assert.equal((await fetch(base + '/api/news?source=bbc')).status, 200);
  assert.deepEqual(calls.at(-1), ['general', '', 'bbc']);
  assert.equal((await fetch(base + '/api/news?category=invalid')).status, 400);
  assert.equal((await fetch(base + '/api/news?category=fail')).status, 502);
  const weather = await fetch(base + '/api/weather?latitude=34&longitude=-118');
  assert.deepEqual(await weather.json(), { latitude: 34, longitude: -118, daily: [] });
  assert.equal((await fetch(base + '/api/weather?latitude=999')).status, 400);
});
