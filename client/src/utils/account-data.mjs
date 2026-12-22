export const readingKinds = Object.freeze({
  bookmarks: 'grapevine-bookmarks',
  favorites: 'grapevine-favorites',
  favoritePublishers: 'grapevine-favorite-publishers',
  history: 'grapevine-history',
});

export const emptyReadingData = () => Object.fromEntries(Object.keys(readingKinds).map(kind => [kind, []]));

const articleKinds = new Set(['bookmarks', 'history']);
const validHttpUrl = value => {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol) ? value : '';
  } catch { return ''; }
};
const text = (value, length) => typeof value === 'string' ? value.slice(0, length) : '';

export function itemKey(kind, item) {
  return articleKinds.has(kind) ? item?.url : item;
}

export function normalizeItem(kind, item) {
  if (!Object.hasOwn(readingKinds, kind)) return null;
  if (!articleKinds.has(kind)) {
    return typeof item === 'string' && /^[a-z0-9_-]{1,80}$/i.test(item) ? item : null;
  }
  const url = validHttpUrl(item?.url);
  const title = text(item?.title, 500);
  if (!url || !title) return null;
  const result = {
    url,
    title,
    description: text(item.description, 3000),
    urlToImage: validHttpUrl(item.urlToImage),
    publishedAt: text(item.publishedAt, 40),
    source: { id: text(item.source?.id, 80), name: text(item.source?.name, 200), url: validHttpUrl(item.source?.url) },
  };
  if (kind === 'history') {
    const timestamp = Date.parse(item.readAt);
    if (!Number.isFinite(timestamp)) return null;
    result.readAt = new Date(timestamp).toISOString();
  }
  return result;
}

export function normalizeList(kind, items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  return items.flatMap(value => {
    const item = normalizeItem(kind, value);
    const key = itemKey(kind, item);
    if (!item || seen.has(key)) return [];
    seen.add(key);
    return [item];
  });
}

// A single row per preference/article means two devices adding different items never
// clobber one another by replacing the entire user's reading list.
export function itemChanges(kind, previous, next) {
  const before = new Map(previous.map(item => [itemKey(kind, item), item]));
  const after = new Map(next.map(item => [itemKey(kind, item), item]));
  const changes = [];
  for (const [key, value] of after) {
    if (JSON.stringify(before.get(key)) !== JSON.stringify(value)) changes.push({ kind, key, value });
  }
  for (const key of before.keys()) {
    if (!after.has(key)) changes.push({ kind, key, value: null });
  }
  return changes;
}

export function cloudRowsToReadingData(rows) {
  const grouped = emptyReadingData();
  // Preserve insertion order for preferences and newest-first for article lists.
  for (const row of [...rows].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))) {
    if (!Object.hasOwn(grouped, row.kind)) continue;
    const item = normalizeItem(row.kind, row.payload);
    if (!item || itemKey(row.kind, item) !== row.item_key) continue;
    grouped[row.kind].push(item);
  }
  for (const kind of Object.keys(grouped)) {
    grouped[kind] = normalizeList(kind, grouped[kind]);
  }
  grouped.history.sort((a, b) => b.readAt.localeCompare(a.readAt));
  grouped.favorites.reverse();
  grouped.favoritePublishers.reverse();
  return grouped;
}

export function guestImport(userId, guest, date = new Date().toISOString()) {
  return Object.keys(readingKinds).flatMap(kind => normalizeList(kind, guest[kind]).map((item, i) => ({
    user_id: userId,
    kind,
    item_key: itemKey(kind, item),
    payload: item,
    // Keep earlier article entries nearer the top instead of assigning identical dates.
    updated_at: new Date(Date.parse(date) - i).toISOString(),
  })));
}
