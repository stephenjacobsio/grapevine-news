export function readStored(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch { return fallback; }
}

export function storeValue(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* unavailable or full */ }
}

export function toggleBookmark(bookmarks, article) {
  const existing = bookmarks.some(item => item.url === article.url);
  return existing ? bookmarks.filter(item => item.url !== article.url) : [article, ...bookmarks];
}

export function toggleFavorite(favorites, category) {
  return favorites.includes(category) ? favorites.filter(item => item !== category) : [...favorites, category];
}
