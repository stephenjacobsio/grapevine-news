export async function getNews({ category, query, signal }) {
  const params = new URLSearchParams({ category, queryString: query });
  const response = await fetch(`/api/news?${params}`, { signal });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data)) throw new Error(data.error || 'Unable to load news');
  return data;
}
