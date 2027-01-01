const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createNewsService, rssArticle, balancedArticles } = require('../services/news');

const publisher = (id, name) => ({ id, name, url: `https://${id}.example.com`, feeds: { general: `https://${id}.example.com/rss`, technology: `https://${id}.example.com/tech/rss` } });
const config = [publisher('one', 'One News'), publisher('two', 'Two News')];
const makeFeed = (title, url) => `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Example</title><link>https://example.com</link><description>News</description><item><title>${title}</title><link>${url}</link><pubDate>Fri, 20 Nov 2026 10:00:00 GMT</pubDate><media:content url="https://example.com/image.jpg" type="image/jpeg"/></item></channel></rss>`;
const options = { key: '' };

test('RSS parser preserves first-party image, normalized date and attribution', async () => {
  const service = createNewsService({ config, fetchImpl: async url => new Response(makeFeed(new URL(url).hostname, url)) });
  const result = await service.getNewsResult(options);
  assert.equal(result.articles.length, 2);
  assert.equal(result.articles[0].urlToImage, 'https://example.com/image.jpg');
  assert.equal(result.articles[0].publishedAt, '2026-11-20T10:00:00.000Z');
  assert.deepEqual(result.articles[0].source, { id: 'one', name: 'One News', url: 'https://one.example.com' });
  assert.equal(result.sources.length, 2);
  assert.equal(result.stale, false);
  assert.deepEqual(result.unavailableSources, []);
  assert.equal(rssArticle({ title: 'H', link: 'https://example.com/', mediaContent: [{ $: { url: 'javascript:alert(1)', type: 'image/png' } }] }, 'general').urlToImage, '');
  assert.equal(rssArticle({ title: 'H', link: 'https://example.com/', mediaContent: [{ $: { url: 'https://example.com/image.jpg?width=140', width: '140' } }, { $: { url: 'https://example.com/image.jpg?width=700', width: '700' } }] }, 'general').urlToImage, 'https://example.com/image.jpg?width=700');
  assert.equal(rssArticle({ title: 'H', link: 'https://example.com/', enclosure: { url: 'https://example.com/enclosure.png', type: 'image/png' } }, 'general').urlToImage, 'https://example.com/enclosure.png');
});
test('separate publisher failures do not remove successful feeds', async () => {
  const service = createNewsService({
    config, fetchImpl: async url => url.includes('two.') ? new Response('Unavailable', { status: 503 }) : new Response(makeFeed('Headline', url)),
  });
  const result = await service.getNewsResult(options);
  assert.equal(result.articles.length, 1);
  assert.deepEqual(result.unavailableSources, ['Two News']);
  assert.equal(result.stale, false);
  assert.equal(result.sources.length, 2);
  await assert.rejects(service.getNewsResult({ ...options, source: 'two' }), /unavailable/i);
});
test('cache coalesces simultaneous requests and falls back to bounded stale data', async () => {
  let calls = 0;
  let current = 100;
  let fail = false;
  const service = createNewsService({
    config: config.slice(0, 1), now: () => current, ttlMs: 10, staleMs: 100,
    fetchImpl: async url => { calls += 1; return fail ? new Response('Unavailable', { status: 503 }) : new Response(makeFeed('Headline', url)); },
  });
  const [a,b] = await Promise.all([service.getNewsResult(options), service.getNewsResult(options)]);
  assert.deepEqual(a,b);
  assert.equal(calls, 1);
  current += 5;
  await service.getNewsResult(options);
  assert.equal(calls, 1);
  fail = true;
  current += 10;
  const stale = await service.getNewsResult(options);
  assert.equal(stale.stale, true);
  assert.equal(stale.updatedAt, a.updatedAt);
  assert.deepEqual(stale.articles, a.articles);
  current += 101;
  await assert.rejects(service.getNewsResult(options), /unavailable/i);
});
test('source filter only fetches selected publisher and remains compatible with getNews', async () => {
  const calls = [];
  const service = createNewsService({ config, fetchImpl: async url => {
    calls.push(url); return new Response(makeFeed('Satellite launched', url));
  }});
  const result = await service.getNewsResult({ ...options, category: 'technology', source: 'two' });
  assert.deepEqual(calls, ['https://two.example.com/tech/rss']);
  assert.equal(result.sources.length, 2);
  assert.equal(result.articles[0].source.id, 'two');
  assert.deepEqual(await service.getNews({ ...options, source: 'two', query: 'satellite' }), result.articles.map(a => ({ ...a, url: 'https://two.example.com/rss' })).slice(0, 1));
  await assert.rejects(service.getNewsResult({ ...options, source: 'bad' }), RangeError);
  await assert.rejects(service.getNewsResult({ ...options, category: 'bad' }), RangeError);
});
test('deduplication removes matching URLs and same-publisher titles but preserves independent coverage', () => {
  const article = (title, url, id, publishedAt = '2026-11-20T10:00:00Z') => ({ title, url, source: { id }, publishedAt });
  const articles = [
    article('The vote passed', 'https://example.com/1?utm_source=x', 'one'),
    article('Same story', 'https://example.com/1', 'one'),
    article('THE VOTE PASSED!', 'https://other.example.com/9', 'two'),
    article('How the vote passed', 'https://other.example.com/10', 'two'),
    article('What comes next', 'https://example.com/2', 'one'),
    article('The vote passed!', 'https://example.com/3', 'one'),
  ];
  assert.deepEqual(balancedArticles(articles).map(a => a.title), ['The vote passed', 'THE VOTE PASSED!', 'What comes next', 'How the vote passed']);
  assert.deepEqual(new Set(balancedArticles(articles, 2).map(a => a.source.id)), new Set(['one','two']));
});

test('self-hosted catalog includes mainstream, all demo publishers, and verified regional and international sources', async () => {
  const { publishers, categories, createNewsService } = require('../services/news');
  const { publishers:demo } = require('../services/public-demo');
  assert.ok(demo.every(p=>publishers.some(x=>x.id===p.id)));
  assert.ok(['bbc','guardian','abc','fox','washington-post','nbc','npr','cbs','kpbs','calmatters','global-voices'].every(id=>publishers.some(p=>p.id===id)));
  assert.ok(['world','entertainment','sports'].every(category=>categories.includes(category)));
  const service=createNewsService();
  assert.ok(service.getSources({category:'local'}).some(p=>p.id==='kpbs'));
  assert.ok(service.getSources({category:'general'}).some(p=>p.id==='kpbs'));
});

test('personal-mode feeds use actual larger media and reject tracking pixels and logos', () => {
  const {rssArticle}=require('../services/news');
  const item={title:'Live article',link:'https://example.org/story',thumbnail:[{$:{url:'https://example.org/photo-small.jpg'}}],mediaContent:[{$:{type:'image/jpeg',url:'https://example.org/photo-large.jpg',width:'800'}}]};
  assert.equal(rssArticle(item,'general').urlToImage,'https://example.org/photo-large.jpg');
  const embedded={title:'Headline',link:'https://example.org/story',content:'<img src="https://example.org/tracking.gif" width="1" height="1"><img src="https://example.org/logo.png"><figure><img src="https://example.org/story-photo.jpg" width="600" height="400"></figure>'};
  assert.equal(rssArticle(embedded,'general').urlToImage,'https://example.org/story-photo.jpg');
  assert.equal(rssArticle({...embedded,content:'<img src="https://example.org/logo.png">'},'general').urlToImage,'');
});
