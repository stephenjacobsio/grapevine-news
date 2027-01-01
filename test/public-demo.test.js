const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPublicNews, createPublicWeather, publishers } = require('../services/public-demo');

test('public news uses only allowlisted official feeds, never NewsAPI or unverified images', async () => {
  const urls = [];
  const getNews = createPublicNews({
    fetchImpl: async url => {
      urls.push(url);
      return new Response(`<rss version="2.0"><channel><title>Test</title><link>https://example.gov</link><description>Test</description>
      <item><title>${new URL(url).hostname}</title><link>${url}</link><enclosure url="https://example.com/photo.jpg" type="image/jpeg"/></item></channel></rss>`);
    },
  });
  const result = await getNews({ key: 'unused-key' });
  assert.deepEqual(new Set(urls), new Set(publishers.filter(publisher => publisher.feeds.general).map(publisher => publisher.feeds.general)));
  assert.equal(result.articles.length, publishers.filter(publisher => publisher.feeds.general).length);
  assert.ok(result.articles.every(article => article.urlToImage === ''));
  assert.ok(result.sources.every(source => source.id !== 'newsapi'));
  await assert.rejects(getNews({ source: 'bbc' }), RangeError);
  assert.deepEqual((await getNews({ category: 'sports' })).articles, []);
  assert.equal(urls.length, publishers.filter(publisher => publisher.feeds.general).length);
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

test('public demo uses only verified photos actually embedded in NASA feed article with credit', async () => {
  const getNews = createPublicNews({ fetchImpl: async () => new Response(`<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>NASA</title><link>https://www.nasa.gov/</link><description>Test</description><item><title>Rocket rollout</title><link>https://www.nasa.gov/news/rocket</link><content:encoded><![CDATA[<div class="hds-media-wrapper"><figure><img src="https://www.nasa.gov/wp-content/uploads/2026/12/photo.jpg?w=2048" srcset="https://www.nasa.gov/wp-content/uploads/2026/12/photo.jpg?resize=300,200 300w, https://www.nasa.gov/wp-content/uploads/2026/12/photo.jpg?resize=768,512 768w" alt="Rocket at the launch pad"/></figure><figcaption><div class="hds-credits">NASA/Photographer</div></figcaption></div>]]></content:encoded></item></channel></rss>`) });
  const result = await getNews({source:'nasa'});
  assert.equal(result.articles[0].urlToImage, 'https://www.nasa.gov/wp-content/uploads/2026/12/photo.jpg?resize=768,512');
  assert.equal(result.articles[0].imageCredit, 'NASA/Photographer');
});

test('local category reads the official city press index and district RSS only; no unrelated or unsafe URLs', async () => {
  const calls = [];
  const getNews = createPublicNews({ fetchImpl: async url => {
    calls.push(url);
    return new Response(url.includes('mayor.lacity.gov') ?
      '<div class="view-id-pressroomview"><div class="view-content"><ul><li><a href="/news/local-update">Local update</a><small>Posted on 12/31/2026</small></li><li><a href="https://wrong.example/news/fake">Incorrect</a><small>Posted on 12/31/2026</small></li></ul></div></div>' :
      '<rss version="2.0"><channel><title>District</title><link>https://kathrynbarger.lacounty.gov/</link><description>Test</description><item><title>County update</title><link>https://kathrynbarger.lacounty.gov/county-update/</link><pubDate>Wed, 30 Dec 2026 17:00:00 GMT</pubDate></item></channel></rss>');
  } });
  const result = await getNews({ category: 'local', key: 'not-used' });
  assert.deepEqual(result.sources.map(s => s.id), ['la-mayor', 'la-county-district-5']);
  assert.equal(result.articles.length, 2);
  assert.equal(result.articles[0].publishedAt, '2026-12-31');
  assert.equal(result.articles[0].url, 'https://mayor.lacity.gov/news/local-update');
  assert.ok(result.articles.every(a => !a.urlToImage));
  assert.equal(calls.length, 2);
  await assert.rejects(getNews({ category: 'local', source: 'nasa' }), RangeError);
  await assert.rejects(getNews({ category: 'general', source: 'la-mayor' }), RangeError);
});

test('NWS hourly forecasts expose real precipitation and tolerate an unavailable hourly feed', async () => {
  const forecast = 'https://api.weather.gov/gridpoints/LOX/155,45/forecast';
  const period = { startTime: '2026-12-31T10:00:00-08:00', isDaytime: true, temperature: 62, shortForecast: 'Rain', probabilityOfPrecipitation: { value: 70 }, windSpeed: '5 mph' };
  for (const hourlyState of ['valid', 'unavailable', 'unsafe']) {
    const calls = [];
    const getWeather = createPublicWeather({ fetchImpl: async url => {
      calls.push(url);
      if (url.includes('/points/')) return Response.json({ properties: { forecast, forecastHourly: hourlyState === 'unsafe' ? 'https://wrong.example/forecast/hourly' : forecast + '/hourly', timeZone: 'America/Los_Angeles' } });
      if (url.endsWith('/hourly') && hourlyState === 'unavailable') return new Response('', { status: 503 });
      return Response.json({ properties: { periods: [period] } });
    } });
    const weather = await getWeather();
    assert.equal(weather.current.precipitation, 70);
    assert.equal(weather.daily[0].precipitation, 70);
    assert.equal(weather.hourly.length, hourlyState === 'valid' ? 1 : 0);
    assert.equal(calls.some(url => url.includes('wrong.example')), false);
  }
});
