const Parser = require('rss-parser');
const { createHash } = require('node:crypto');
const { publicPublishers } = require('./public-publishers');
const { parseDocument, DomUtils } = require('htmlparser2');

const categories = ['general', 'world', 'us', 'business', 'entertainment', 'sports', 'science', 'technology', 'health', 'local'];
const bbc = 'https://feeds.bbci.co.uk/news';
const feeds = {
  general: `${bbc}/rss.xml`, world: `${bbc}/world/rss.xml`, us: `${bbc}/us_and_canada/rss.xml`,
  business: `${bbc}/business/rss.xml`, entertainment: `${bbc}/entertainment_and_arts/rss.xml`,
  sports: 'https://feeds.bbci.co.uk/sport/rss.xml', science: `${bbc}/science_and_environment/rss.xml`,
  technology: `${bbc}/technology/rss.xml`, health: `${bbc}/health/rss.xml`,
};
const mapFeeds = (base, paths, suffix = '') => Object.fromEntries(Object.entries(paths)
  .map(([category, path]) => [category, base + path + suffix]));
// First-party publisher feeds; keep attribution and original links, never scrape articles.
const publishers = [
  { id: 'bbc', name: 'BBC News', url: 'https://www.bbc.com/news', feeds },
  { id: 'guardian', name: 'The Guardian', url: 'https://www.theguardian.com/us', feeds: mapFeeds('https://www.theguardian.com/', {
    general: 'us', world: 'world', us: 'us-news', business: 'business', entertainment: 'culture', sports: 'sport',
    science: 'science', technology: 'technology', health: 'society/health',
  }, '/rss') },
  { id: 'abc', name: 'ABC News', url: 'https://abcnews.go.com/', feeds: mapFeeds('https://abcnews.go.com/abcnews/', {
    general: 'topstories', world: 'internationalheadlines', us: 'usheadlines', business: 'businessheadlines',
    entertainment: 'entertainmentheadlines', technology: 'technologyheadlines', health: 'healthheadlines',
  }) },
  { id: 'fox', name: 'Fox News', url: 'https://www.foxnews.com/', feeds: mapFeeds('https://moxie.foxnews.com/google-publisher/', {
    general: 'latest', world: 'world', us: 'us', entertainment: 'entertainment', sports: 'sports', science: 'science',
    technology: 'tech', health: 'health',
  }, '.xml') },
  { id: 'washington-post', name: 'The Washington Post', url: 'https://www.washingtonpost.com/', feeds: mapFeeds('https://feeds.washingtonpost.com/rss/', {
    general: 'national', world: 'world', us: 'national', business: 'business', sports: 'sports', technology: 'technology',
  }) },
  { id: 'nbc', name: 'NBC News', url: 'https://www.nbcnews.com/', feeds: mapFeeds('https://feeds.nbcnews.com/nbcnews/public/', {
    general: 'news', world: 'world', us: 'us-news', business: 'business', entertainment: 'popculture', science: 'science',
    technology: 'tech', health: 'health',
  }) },
  { id: 'npr', name: 'NPR', url: 'https://www.npr.org/', feeds: mapFeeds('https://feeds.npr.org/', {
    general: '1001', world: '1004', us: '1003', business: '1006', entertainment: '1008', sports: '1055',
    science: '1007', technology: '1019', health: '1128',
  }, '/rss.xml') },
  { id: 'cbs', name: 'CBS News', url: 'https://www.cbsnews.com/', ttlMs: 30 * 60 * 1000, feeds: mapFeeds('https://www.cbsnews.com/latest/rss/', {
    general: 'main', world: 'world', us: 'us', business: 'moneywatch', entertainment: 'entertainment',
    technology: 'technology', health: 'health', science: 'science', sports: 'sports',
  }) },
  { id: 'kpbs', name: 'KPBS', url: 'https://www.kpbs.org/', feeds: { general: 'https://www.kpbs.org/index.rss', local: 'https://www.kpbs.org/index.rss', us: 'https://www.kpbs.org/index.rss' } },
  { id: 'calmatters', name: 'CalMatters', url: 'https://calmatters.org/', feeds: { general: 'https://calmatters.org/feed/', local: 'https://calmatters.org/feed/', us: 'https://calmatters.org/feed/' }, licenseUrl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/' },
  { id: 'global-voices', name: 'Global Voices', url: 'https://globalvoices.org/', feeds: { general: 'https://globalvoices.org/feed/', world: 'https://globalvoices.org/feed/' }, licenseUrl: 'https://creativecommons.org/licenses/by/3.0/' },
  ...publicPublishers,
];
const apiPublisher = { id: 'newsapi', name: 'NewsAPI publishers', url: 'https://newsapi.org/' };
const parser = new Parser({
  timeout: 8000,
  customFields: { item: [
    ['media:thumbnail', 'thumbnail', { keepArray: true }],
    ['media:content', 'mediaContent', { keepArray: true }],
    ['media:group', 'mediaGroup', { keepArray: true }],
  ] },
});
const TTL = 5 * 60 * 1000;
const MAX_STALE = 24 * 60 * 60 * 1000;

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
const array = value => Array.isArray(value) ? value : value ? [value] : [];
function imageFrom(item) {
  const thumbnails = array(item.thumbnail).concat(array(item.mediaGroup).flatMap(group => array(group['media:thumbnail'])));
  const media = array(item.mediaContent).concat(array(item.mediaGroup).flatMap(group => array(group['media:content'])));
  const options = [
    ...media.filter(node => {
      const attrs = node.$ || {};
      return attrs.medium === 'image' || /^image\//i.test(attrs.type || '')
        || (!attrs.medium && !attrs.type && /\.(?:jpe?g|png|webp|gif|avif)(?:[?#]|$)/i.test(attrs.url || ''));
    }).sort((a, b) => (Number(b.$?.width) || 0) - (Number(a.$?.width) || 0)).map(node => node.$?.url),
    ...thumbnails.map(node => node.$?.url || node.url),
    ...array(item.enclosure).filter(node => /^image\//i.test(node.type || '')).map(node => node.url),
  ];
  return options.map(safeUrl).find(url => url && !/(?:[\/_-](?:logo|pixel|spacer|tracker|tracking|avatar)[\/_.-]|[?&](?:width|height)=1(?:&|$))/i.test(url)) || embeddedArticlePhoto(item);
}

// Personal reading mode can also use a genuine picture shipped in the article's
// RSS content. No linked-article scraping; exclude logos, tracking pixels,
// avatars, and graphics explicitly described as illustrative.
function embeddedArticlePhoto(item) {
  const html = item['content:encoded'] || item.content;
  if (typeof html !== 'string' || html.length > 512_000) return '';
  const doc = parseDocument(html);
  for (const image of DomUtils.findAll(n => n.name === 'img', doc.children)) {
    const attrs = image.attribs || {};
    const raw = attrs.src || attrs['data-src'];
    const url = safeUrl(raw);
    if (!url || !/\.(?:jpe?g|webp|avif|png)(?:[?#]|$)/i.test(url)
      || /(?:logo|avatar|illustration|infographic|tracking|spacer|pixel|badge|banner|placeholder|icon)/i.test(url + ' ' + (attrs.alt || ''))
      || (attrs.width && Number(attrs.width) < 100) || (attrs.height && Number(attrs.height) < 70)) continue;
    return url;
  }
  return '';
}
function dateValue(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : date.toISOString();
}
function rssArticle(item, category, publisher = publishers[0]) {
  const photo = publisher.feedPhoto?.(item);
  return {
    title: typeof item.title === 'string' ? item.title.trim() : '',
    url: safeUrl(item.link),
    urlToImage: publisher.feedPhoto ? (photo?.url || '') : publisher.includeImages === false ? '' : imageFrom(item),
    ...(photo?.credit ? { imageCredit: photo.credit } : {}),
    ...(publisher.licenseUrl && typeof item.creator === 'string' ? { author: item.creator, licenseUrl: publisher.licenseUrl } : {}),
    publishedAt: dateValue(item.isoDate || item.pubDate),
    source: { id: publisher.id, url: publisher.url, name: publisher.id === 'bbc' && category === 'sports' ? 'BBC Sport' : publisher.name },
  };
}
function normalizedUrl(value) {
  const url = new URL(value);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(key) || /^(fbclid|gclid|mc_cid|mc_eid|at_medium|at_campaign|at_custom[1-9]|guccounter)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  return url.href;
}
function normalizedTitle(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu, ' ').trim();
}
const sortNewest = (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);

// Deduplicate within an outlet; keep independent publishers’ coverage for the story group.
// Preserve chronological order within each source and reserve an even share for each
// contributing outlet. The overall feed is then sorted newest-first.
function balancedArticles(articles, limit = 80) {
  const urls = new Set();
  const titles = new Set();
  const groups = new Map();
  for (const article of [...articles].sort(sortNewest)) {
    const url = normalizedUrl(article.url);
    const title = `${article.source.id}:${normalizedTitle(article.title)}`;
    if (urls.has(url) || titles.has(title)) continue;
    urls.add(url);
    titles.add(title);
    const group = groups.get(article.source.id) || [];
    group.push(article);
    groups.set(article.source.id, group);
  }
  const result = [];
  while (result.length < limit) {
    let added = false;
    for (const group of groups.values()) {
      if (!group.length || result.length >= limit) continue;
      result.push(group.shift());
      added = true;
    }
    if (!added) break;
  }
  return result.sort(sortNewest);
}

function createNewsService({
  fetchImpl = globalThis.fetch, now = Date.now, config = publishers,
  ttlMs = TTL, staleMs = MAX_STALE, timeoutMs = 15000, limit = 80
} = {}) {
  const cache = new Map();
  const inFlight = new Map();
  const failures = new Map();
  const MAX_CACHE_ENTRIES = 160;

  function getSources({ key = process.env.NEWS_API_KEY, category = 'general' } = {}) {
    const available = config.filter(p => category === 'local' ? !!p.feeds.local : Object.keys(p.feeds).some(name => name !== 'local'));
    return [...available, ...(key && category !== 'local' ? [apiPublisher] : [])].map(({ id, name, url }) => ({ id, name, url }));
  }
  function cacheSet(id, value) {
    cache.delete(id);
    cache.set(id, value);
    if (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  }
  async function cached(id, fetchArticles, lifetime, retryMs = Math.min(lifetime, 60 * 1000)) {
    const saved = cache.get(id);
    if (saved && now() - saved.time < lifetime) return { ...saved, stale: false };
    if (inFlight.has(id)) return inFlight.get(id);
    const lastFailure = failures.get(id);
    if (lastFailure !== undefined && now() - lastFailure < retryMs) {
      if (saved && now() - saved.time <= staleMs) return { ...saved, stale: true };
      throw new Error('News feed temporarily unavailable');
    }
    const pending = (async () => {
      try {
        const articles = await fetchArticles();
        const fresh = { articles, time: now() };
        cacheSet(id, fresh);
        failures.delete(id);
        return { ...fresh, stale: false };
      } catch (error) {
        failures.delete(id);
        failures.set(id, now());
        if (failures.size > MAX_CACHE_ENTRIES) failures.delete(failures.keys().next().value);
        if (saved && now() - saved.time <= staleMs) return { ...saved, stale: true };
        throw error;
      }
    })();
    inFlight.set(id, pending);
    try { return await pending; }
    finally { inFlight.delete(id); }
  }
  function readFeed(publisher, category) {
    return cached(publisher.feeds[category], async () => {
      const response = await fetchImpl(publisher.feeds[category], { headers: { 'User-Agent': 'GrapevineNews/1.0 (+https://github.com/stephenjacobsio/grapevine-news)', Accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5' }, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error('News feed temporarily unavailable');
      const body = await response.text();
      const items = publisher.readIndex ? publisher.readIndex(body) : (await parser.parseString(body)).items;
      return items.map(item => rssArticle(item, category, publisher)).filter(article => article.title && article.url);
    }, publisher.ttlMs ?? ttlMs, publisher.ttlMs);
  }
  function newsApi(category, query, key) {
    const endpoint = query ? 'everything' : 'top-headlines';
    const params = new URLSearchParams(query
      ? { q: query, language: 'en', sortBy: 'publishedAt', pageSize: '50' }
      : { country: 'us', category: ['us', 'world'].includes(category) ? 'general' : category, pageSize: '50' });
    // Don't fetch arbitrary user queries indefinitely; cap the cache, and omit the key from the URL.
    const credential = createHash('sha256').update(key).digest('hex');
    return cached('newsapi:' + credential + ':' + category + ':' + query, async () => {
      const response = await fetchImpl(`https://newsapi.org/v2/${endpoint}?${params}`, {
        headers: { 'X-Api-Key': key }, signal: AbortSignal.timeout(timeoutMs),
      });
      const body = await response.json();
      if (!response.ok || !Array.isArray(body.articles)) throw new Error('NewsAPI unavailable');
      return body.articles.map(article => ({
        title: article.title || '',
        description: article.description || '',
        url: safeUrl(article.url),
        urlToImage: safeUrl(article.urlToImage),
        publishedAt: dateValue(article.publishedAt),
        source: { id: 'newsapi', name: article.source?.name || 'News source', url: safeUrl(article.url) ? new URL(article.url).origin : '' },
      })).filter(article => article.title && article.url && article.title !== '[Removed]');
    }, ttlMs);
  }
  async function getNewsResult({ category = 'general', query = '', source = 'all', key = process.env.NEWS_API_KEY } = {}) {
    if (!categories.includes(category)) throw new RangeError('Unknown category');
    const sources = getSources({ key, category });
    if (source !== 'all' && !sources.some(publisher => publisher.id === source)) throw new RangeError('Unknown source');
    const allowed = new Set(sources.map(publisher => publisher.id));
    const selected = config.filter(publisher => allowed.has(publisher.id) && (source === 'all' || source === publisher.id));
    const jobs = selected.filter(publisher => publisher.feeds[category]).map(publisher => ({
      publisher, promise: readFeed(publisher, category),
    }));
    if (key && category !== 'local' && (source === 'all' || source === 'newsapi') && (query || category !== 'world')) {
      jobs.push({ publisher: apiPublisher, promise: newsApi(category, query, key) });
    }
    const outcomes = await Promise.allSettled(jobs.map(job => job.promise));
    const successful = outcomes.filter(result => result.status === 'fulfilled').map(result => result.value);
    const unavailableSources = jobs.filter((_, index) => outcomes[index].status === 'rejected').map(job => job.publisher.name);
    if (jobs.length && !successful.length) throw new Error('News feeds temporarily unavailable');
    let articles = successful.flatMap(result => result.articles);
    if (query) {
      // Search the live selected category and previously cached categories, not the entire web.
      // This avoids loading dozens of feeds whenever a user types a search.
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (category === 'general') {
        for (const publisher of selected) {
          for (const url of new Set(Object.values(publisher.feeds))) {
            const saved = cache.get(url);
            if (saved && now() - saved.time < (publisher.ttlMs ?? ttlMs)) articles.push(...saved.articles);
          }
        }
      }
      articles = articles.filter(article => terms.every(term => article.title.toLowerCase().includes(term)
        || (article.description || '').toLowerCase().includes(term)));
    }
    return {
      articles: balancedArticles(articles, limit),
      sources, stale: successful.some(result => result.stale),
      updatedAt: successful.length ? new Date(Math.min(...successful.map(result => result.time))).toISOString() : null,
      unavailableSources,
    };
  }
  const getNews = async options => (await getNewsResult(options)).articles;
  return { getNews, getNewsResult, getSources };
}
const service = createNewsService({ limit: 160 });
module.exports = { ...service, createNewsService, safeUrl, feeds, categories, rssArticle, publishers, balancedArticles };
