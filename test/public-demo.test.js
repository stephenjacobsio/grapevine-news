const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPublicNews, createPublicWeather, publishers } = require('../services/public-demo');

test('public news uses only allowlisted official feeds, never NewsAPI or publisher images', async () => {
  const urls = [];
  const getNews = createPublicNews({
    fetchImpl: async url => {
      urls.push(url);
      return new Response(`<rss version="2.0"><channel><title>Test</title><link>https://example.gov</link><description>Test</description>
      <item><title>${new URL(url).hostname}</title><link>${url}</link><enclosure url="https://example.com/photo.jpg" type="image/jpeg"/></item></channel></rss>`);
    },
  });
  const result = await getNews({ key: 'unused-key' });
  assert.deepEqual(new Set(urls), new Set(publishers.map(publisher => publisher.feeds.general)));
  assert.equal(result.articles.length, publishers.length);
  assert.ok(result.articles.every(article => article.urlToImage === ''));
  assert.ok(result.sources.every(source => source.id !== 'newsapi'));
  await assert.rejects(getNews({ source: 'bbc' }), RangeError);
  assert.deepEqual((await getNews({ category: 'sports' })).articles, []);
  assert.equal(urls.length, publishers.length);
});

test('public weather always uses default location, labels forecast data and preserves missing temperatures', async () => {
  const calls = [];
  const getWeather = createPublicWeather({
    fetchImpl: async (url, options) => {
      calls.push(url);
      assert.match(options.headers['User-Agent'], /GrapevineNews/);
      return new Response(JSON.stringify(calls.length === 1
        ? { properties: { forecast: 'https://api.weather.gov/gridpoints/LOX/155,45/forecast', timeZone: 'America/Los_Angeles' } }
        : { properties: { periods: [
          { startTime: '2026-12-29T18:00:00-08:00', isDaytime: false, temperature: 45, shortForecast: 'Rain' },
          { startTime: '2026-12-30T06:00:00-08:00', isDaytime: true, temperature: 68, shortForecast: 'Sunny' },
          { startTime: '2026-12-30T18:00:00-08:00', isDaytime: false, temperature: 48, shortForecast: 'Clear' },
        ] } }));
    },
  });
  const weather = await getWeather(40.71, -74.01);
  assert.equal(calls[0], 'https://api.weather.gov/points/34.05,-118.24');
  assert.equal(weather.current.temperature, 45);
  assert.equal(weather.daily[0].high, null);
  assert.equal(weather.daily[1].high, 68);
  assert.equal(weather.daily[1].low, 48);
  assert.equal(weather.timezone, 'America/Los_Angeles');
  assert.equal(weather.daily[0].icon, '🌧️');
  await getWeather(0, 0);
  assert.equal(calls.length, 2);
});
