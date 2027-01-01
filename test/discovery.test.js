const { test } = require('node:test');
const assert = require('node:assert/strict');

const fixtureDate = '2026-12-20T18:00:00.000Z';
const fixtureNow = Date.parse('2026-12-21T00:00:00.000Z');
const article = (title, url, id, publishedAt = fixtureDate, name = id) => ({
  title, url: 'https://example.com/' + url, publishedAt, source: { id, name },
});

test('discovery filters dates, sources, keywords and sorts without mutating the feed', async () => {
  const { filterArticles } = await import('../client/src/utils/discovery.mjs');
  const current = article('California winter storm forecast', 'current', 'bbc');
  const older = article('Winter storm impacts California', 'older', 'guardian', '2026-12-18T05:00:00.000Z');
  const weekOld = article('California winter storm warnings', 'last-week', 'bbc', '2026-12-15T06:00:00.000Z');
  const missing = article('Winter storm California', 'undated', 'bbc', '');
  const future = article('California winter storm alert', 'future', 'bbc', '2026-12-22T06:00:00.000Z');
  const another = article('Winter storms in New York', 'other', 'bbc');
  const feed = [current, older, missing, future, weekOld, another];
  assert.deepEqual(filterArticles(feed, { now: fixtureNow, dateRange: '24h', source: 'bbc', query: 'CALIFORNIA storm' }), [current]);
  assert.deepEqual(filterArticles(feed, { now: fixtureNow, dateRange: '3d', query: 'storm California', sort: 'oldest' }), [older, current]);
  assert.deepEqual(filterArticles(feed, { now: fixtureNow, dateRange: '7d', source: 'bbc', query: 'California storm', sort: 'oldest' }), [weekOld, current]);
  assert.deepEqual(filterArticles(feed, { source: 'guardian' }), [older]);
  assert.deepEqual(filterArticles(feed, { query: 'California weather' }), []);
  assert.equal(filterArticles(feed, { sort: 'oldest' }).at(-1), missing);
  assert.deepEqual(feed, [current, older, missing, future, weekOld, another]);
});

test('trending groups close contemporaneous event headlines across distinct publishers and preserves article links', async () => {
  const { groupTrendingStories } = await import('../client/src/utils/discovery.mjs');
  const a = article('Congress passes bill limiting Nvidia AI chip sales to China', 'a', 'bbc');
  const b = article('US Congress approves bill restricting Nvidia AI chips sales to China', 'b', 'guardian');
  const c = article('Congress bill targets Nvidia AI chip sales to China', 'c', 'abc');
  const d = article('Nvidia releases a faster AI chip for gaming laptops', 'd', 'nbc');
  const e = article('Congress passes bill limiting Nvidia AI chip sales to China', 'e', 'guardian', '2026-12-10T18:00:00.000Z');
  const groups = groupTrendingStories([a,b,c,d,e]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].publisherCount, 3);
  assert.deepEqual(groups[0].articles, [a,b,c]);
});

test('trending requires multiple publishers, not repeated headlines from the same publisher', async () => {
  const { groupTrendingStories } = await import('../client/src/utils/discovery.mjs');
  const a = article('Congress passes bill limiting Nvidia AI chip sales to China', 'a', 'bbc', fixtureDate, 'BBC News');
  const b = article('Congress bill limiting Nvidia AI chips sales to China', 'b', 'bbc', fixtureDate, 'BBC Sport');
  const c = article('Congress bill limiting Nvidia AI chip sales to China', 'c', 'newsapi', fixtureDate, 'BBC');
  assert.deepEqual(groupTrendingStories([a,b,c]), []);
  assert.deepEqual(groupTrendingStories([a,a]), []);
});

test('trending avoids grouping broad overlapping topics and bridge stories', async () => {
  const { groupTrendingStories } = await import('../client/src/utils/discovery.mjs');
  const a = article('Los Angeles mayor plans to expand city transit', 'a', 'bbc');
  const b = article('Los Angeles Dodgers announce plans to expand stadium', 'b', 'guardian');
  assert.deepEqual(groupTrendingStories([a,b]), []);
  const left = article('Senate approves wildfire recovery bill for California towns', 'left', 'bbc');
  const bridge = article('Senate wildfire recovery bill includes California towns and Nevada farmers', 'bridge', 'guardian');
  const right = article('California Senate bill includes Nevada farmers and Nevada ranchers', 'right', 'abc');
  const groups = groupTrendingStories([left,bridge,right]);
  assert.ok(groups.every(group => !(group.articles.includes(left) && group.articles.includes(right))));
});

test('standard feed groups only corroborating coverage and respects requested ordering', async () => {
  const { groupFeedArticles } = await import('../client/src/utils/discovery.mjs');
  const a = article('Congress passes bill limiting Nvidia AI chip sales to China','a','bbc');
  const b = article('US Congress approves bill restricting Nvidia AI chips sales to China','b','guardian');
  const c = article('Nvidia releases a faster AI chip for gaming laptops','c','nbc');
  const d = article('The vote passed!', 'd','abc');
  const e = article('THE VOTE PASSED', 'e','cbs');
  const items = groupFeedArticles([b,c,a,e,d]);
  assert.deepEqual(items.map(item => item.article), [b,c,e]);
  assert.deepEqual(items[0].coverage,[a]);
  assert.deepEqual(items[1].coverage,[]);
  assert.deepEqual(items[2].coverage,[d]);
});

test('featured story highlights a recent genuine photo without moving older photos ahead of current news', async () => {
  const { featuredStoryIndex } = await import('../client/src/utils/discovery.mjs');
  const items = ['2026-12-31T15:00:00Z','2026-12-30T15:00:00Z','2026-12-28T14:00:00Z'].map((publishedAt,i)=>({article:{publishedAt,urlToImage:i===0?'':'https://agency.gov/image.jpg'}}));
  assert.equal(featuredStoryIndex(items),1);
  assert.equal(featuredStoryIndex([items[0],{article:{...items[1].article,urlToImage:''}},items[2]]),0);
  assert.equal(featuredStoryIndex(items.slice(0,2)),-1);
});
