export async function getNews({ category, query, source = 'all', signal }) {
  const params = new URLSearchParams({ category, queryString: query, source });
  const response = await fetch(`/api/news?${params}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load news');
  if (Array.isArray(data)) return { articles: data, sources: [], stale: false, unavailableSources: [] };
  if (!Array.isArray(data.articles)) throw new Error('Unable to load news');
  return data;
}
