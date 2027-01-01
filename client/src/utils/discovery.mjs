// Discovery works with the headlines the current feed has actually returned.
const DAY = 24 * 60 * 60 * 1000;
const DATE_WINDOWS = { '24h': DAY, '3d': 3 * DAY, '7d': 7 * DAY };
const timestamp = article => {
  const value = Date.parse(article.publishedAt);
  return Number.isFinite(value) ? value : null;
};

export function filterArticles(articles, {
  dateRange = 'all', sort = 'newest', source = 'all', query = '', now = Date.now(),
} = {}) {
  const cutoff = DATE_WINDOWS[dateRange] ? now - DATE_WINDOWS[dateRange] : null;
  const terms = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  return articles.filter(article => {
    if (source !== 'all' && article.source?.id !== source) return false;
    const date = timestamp(article);
    if (cutoff !== null && (date === null || date < cutoff || date > now)) return false;
    const text = [article.title, article.description].filter(Boolean).join(' ').toLocaleLowerCase();
    return terms.every(term => text.includes(term));
  }).sort((left, right) => {
    const a = timestamp(left);
    const b = timestamp(right);
    if (a === null) return b === null ? 0 : 1;
    if (b === null) return -1;
    return sort === 'oldest' ? a - b : b - a;
  });
}

// Common reporting words carry little evidence that two headlines describe the same event.
const STOP_WORDS = new Set(('a an and are as at be been being but by can could did do does for from had has have how i if in is it its just may more most new no not of on or our out over says say said saying she should so some than that the their them then there these they this those through to too under up us was we were what when where which who why will with would you your after before amid about against again all could first last latest live now today yesterday next still news report reports reporting reported video watch photos explainer analysis opinion update updates story stories people plan plans announces announced announce announcing country countries world time times year years day days week weeks month months make makes made making get gets got getting').split(' '));

function tokens(value) {
  const words = (value || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return new Set(words.filter(word => word.length > 1 && !STOP_WORDS.has(word)).map(word => {
    // A few conservative English inflections, not fuzzy synonym matching.
    if (word.length > 5 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
    if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us') && !word.endsWith('is')) return word.slice(0, -1);
    return word;
  }));
}

function publisherIdentity(article) {
  const source = article.source || {};
  const name = (source.name || '').trim().toLowerCase().replace(/^the\s+/, '').replace(/\s+news$/, '');
  const aliases = { 'bbc sport': 'bbc', 'bbc': 'bbc', 'guardian': 'guardian', 'abc': 'abc', 'fox': 'fox', 'nbc': 'nbc', 'cbs': 'cbs', 'washington post': 'washington-post', 'npr': 'npr' };
  if (aliases[name]) return aliases[name];
  if (source.id && source.id !== 'newsapi') return source.id;
  return name || null;
}

function similar(left, right) {
  if (left.published === null || right.published === null) return false;
  // News can cover the same subject for weeks; only suggest contemporaneous coverage.
  if (Math.abs(left.published - right.published) > 2 * DAY) return false;
  if (left.title === right.title && left.words.size >= 2) return true;
  const common = [...left.words].filter(word => right.words.has(word));
  const union = left.words.size + right.words.size - common.length;
  const shorter = Math.min(left.words.size, right.words.size);
  // Numbers alone do not identify an event. Require at least three shared words,
  // with strong overlap of both headline vocabularies.
  return common.filter(word => /\p{L}/u.test(word)).length >= 3
    && common.length / shorter >= 0.6
    && common.length / union >= 0.4;
}

export function groupTrendingStories(articles) {
  const distinctLinks = new Set();
  const candidates = filterArticles(articles).filter(article => {
    if (!article.url || !article.title || distinctLinks.has(article.url)) return false;
    distinctLinks.add(article.url);
    return true;
  }).map(article => ({
    article, words: tokens(article.title), published: timestamp(article),
    title: article.title.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu, ' ').trim(),
    publisher: publisherIdentity(article),
  }));

  const groups = [];
  for (const candidate of candidates) {
    if (!candidate.publisher) continue;
    // Complete linkage prevents chains of vaguely related headlines merging unrelated events.
    const matches = groups.find(group => group.every(member => similar(member, candidate)));
    if (matches) matches.push(candidate);
    else groups.push([candidate]);
  }
  return groups.map(group => ({
    articles: group.map(member => member.article),
    publisherCount: new Set(group.map(member => member.publisher)).size,
  })).filter(group => group.publisherCount > 1)
    .map(group => ({ ...group, id: group.articles[0].url }))
    .sort((a, b) => b.publisherCount - a.publisherCount
      || (timestamp(b.articles[0]) ?? 0) - (timestamp(a.articles[0]) ?? 0));
}

// Collapse only suggested cross-publisher matches, preserving the feed’s chosen
// sort order and every original article link. Never collapse saved/history lists.
export function groupFeedArticles(articles) {
  const groups = groupTrendingStories(articles);
  const byUrl = new Map();
  for (const group of groups) for (const article of group.articles) byUrl.set(article.url, group);
  const seen = new Set();
  const order = new Map(articles.map((article, i) => [article.url, i]));
  const result = [];
  for (const article of articles) {
    const group = byUrl.get(article.url);
    if (!group) { result.push({ article, coverage: [] }); continue; }
    if (seen.has(group.id)) continue;
    seen.add(group.id);
    const coverage = group.articles.filter(other => other.url !== article.url).sort((a,b) => order.get(a.url) - order.get(b.url));
    result.push({ article, coverage });
  }
  return result;
}


// Highlight a recent real photo without changing the date order of other stories.
export function featuredStoryIndex(items) {
  if (items.length < 3) return -1;
  const newest = Date.parse(items[0].article.publishedAt);
  if (!Number.isFinite(newest)) return 0;
  const recentPhoto = items.findIndex(({ article }) => {
    const time = Date.parse(article.publishedAt);
    return Boolean(article.urlToImage) && Number.isFinite(time) && newest - time <= 72 * 60 * 60 * 1000;
  });
  return recentPhoto >= 0 ? recentPhoto : 0;
}
