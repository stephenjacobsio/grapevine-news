const Parser = require('rss-parser');

const bbc = 'https://feeds.bbci.co.uk/news';
const feeds = {
  general: `${bbc}/rss.xml`,
  business: `${bbc}/business/rss.xml`,
  entertainment: `${bbc}/entertainment_and_arts/rss.xml`,
  sports: 'https://feeds.bbci.co.uk/sport/rss.xml',
  science: `${bbc}/science_and_environment/rss.xml`,
  technology: `${bbc}/technology/rss.xml`,
  health: `${bbc}/health/rss.xml`,
};
const parser = new Parser({
  timeout: 8000,
  customFields: { item: [['media:thumbnail', 'thumbnail', { keepArray: true }]] },
});
const cache = new Map();
const TTL = 5 * 60 * 1000;

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

function rssArticle(item, category) {
  return {
    title: item.title || '',
    url: safeUrl(item.link),
    urlToImage: safeUrl(item.thumbnail?.[0]?.$?.url),
    publishedAt: item.isoDate || item.pubDate || null,
    source: { name: category === 'sports' ? 'BBC Sport' : 'BBC News' },
  };
}

async function readFeed(category) {
  const url = feeds[category];
  const saved = cache.get(url);
  if (saved && Date.now() - saved.time < TTL) return saved.articles;
  // Use publisher-provided links, headlines and embedded thumbnails; no article scraping.
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('News feed temporarily unavailable');
  const feed = await parser.parseString(await response.text());
  const articles = feed.items.map(item => rssArticle(item, category))
    .filter(item => item.title && item.url);
  cache.set(url, { time: Date.now(), articles });
  return articles;
}

async function newsApi(category, query, key) {
  const endpoint = query ? 'everything' : 'top-headlines';
  const params = new URLSearchParams(query
    ? { q: query, language: 'en', sortBy: 'publishedAt', pageSize: '50' }
    : { country: 'us', category: category === 'sports' ? 'sports' : category, pageSize: '50' });
  const response = await fetch(`https://newsapi.org/v2/${endpoint}?${params}`, {
    headers: { 'X-Api-Key': key },
    signal: AbortSignal.timeout(8000),
  });
  const body = await response.json();
  if (!response.ok || !Array.isArray(body.articles)) throw new Error('NewsAPI unavailable; check the server API configuration');
  return body.articles.map(article => ({
    title: article.title || '',
    description: article.description || '',
    url: safeUrl(article.url),
    urlToImage: safeUrl(article.urlToImage),
    publishedAt: article.publishedAt,
    source: { name: article.source?.name || 'News source' },
  })).filter(article => article.title && article.url && article.title !== '[Removed]');
}

async function getNews({ category = 'general', query = '', key = process.env.NEWS_API_KEY } = {}) {
  if (!Object.hasOwn(feeds, category)) throw new RangeError('Unknown category');
  if (key) return newsApi(category, query, key);
  if (!query) return readFeed(category);

  // Search the available feeds, not the entire web.
  const results = await Promise.allSettled(Object.keys(feeds).map(readFeed));
  const successful = results.filter(result => result.status === 'fulfilled');
  if (!successful.length) throw new Error('News feeds temporarily unavailable');
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const unique = new Map();
  for (const { value } of successful) {
    for (const article of value) {
      if (terms.every(term => article.title.toLowerCase().includes(term))) unique.set(article.url, article);
    }
  }
  return [...unique.values()].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
}

module.exports = { getNews, safeUrl, feeds, rssArticle };
