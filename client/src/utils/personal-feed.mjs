export function personalRequests(topics, publishers, source = 'all') {
  const localSources = new Set(['la-mayor', 'la-county-district-5']);
  if (localSources.has(source)) return [{ category: 'local', source }];
  const pairs = [{ category: 'general', source }];
  for (const category of topics) if (category && category !== 'general' && (category !== 'local' || source === 'all')) pairs.push({ category, source });
  if (source === 'all') for (const publisher of publishers) pairs.push({ category: localSources.has(publisher) ? 'local' : 'general', source: publisher });
  return [...new Map(pairs.map(pair => [`${pair.category}:${pair.source}`, pair])).values()];
}

export function combinePersonalFeeds(results, topics, publishers) {
  const entries = new Map();
  const sourceMap = new Map();
  const unavailable = new Set();
  let updatedAt = null;
  let stale = false;
  for (const { data, category } of results) {
    stale ||= !!data.stale;
    if (data.updatedAt && (!updatedAt || data.updatedAt < updatedAt)) updatedAt = data.updatedAt;
    for (const source of data.sources || []) sourceMap.set(source.id, source);
    for (const name of data.unavailableSources || []) unavailable.add(name);
    for (const item of data.articles || []) {
      if (!item.url) continue;
      const score = (topics.includes(category) ? 2 : 0) + (publishers.includes(item.source?.id) ? 1 : 0);
      const previous = entries.get(item.url);
      if (!previous || previous.score < score) entries.set(item.url, { article: item, score });
    }
  }
  const articles = [...entries.values()].sort((a,b) => b.score - a.score || (Date.parse(b.article.publishedAt) || 0) - (Date.parse(a.article.publishedAt) || 0)).slice(0, 120).map(entry => entry.article);
  return { articles, sources: [...sourceMap.values()], stale, updatedAt, unavailableSources: [...unavailable] };
}

export function recordArticleOpen(history, article, now = new Date()) {
  if (!article?.url || !/^https?:\/\//i.test(article.url)) return history;
  return [{ ...article, readAt: now.toISOString() }, ...history.filter(item => item.url !== article.url)].slice(0, 200);
}
