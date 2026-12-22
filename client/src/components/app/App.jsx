import React, { useEffect, useState } from 'react';
import Navigation from '../navigation/navigation';
import Weather from '../weather/weather';
import News from '../news/news';
import { getNews } from '../../services/news.service';
import { readStored, storeValue, toggleBookmark, toggleFavorite } from '../../utils/preferences.mjs';
import './App.css';

const REFRESH_INTERVAL = 5 * 60 * 1000;
const cacheKey = (category, source) => `${category}:${source}`;
const storedArray = key => {
  const value = readStored(key, []);
  return Array.isArray(value) ? value : [];
};
const formatTime = value => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('grapevine-theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    localStorage.setItem('grapevine-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const [category, setCategory] = useState('general');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [bookmarks, setBookmarks] = useState(() => storedArray('grapevine-bookmarks'));
  const [favorites, setFavorites] = useState(() => storedArray('grapevine-favorites'));
  const [savedView, setSavedView] = useState(false);
  const [feed, setFeed] = useState({ articles: [], sources: [], stale: false, unavailableSources: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => storeValue('grapevine-bookmarks', bookmarks), [bookmarks]);
  useEffect(() => storeValue('grapevine-favorites', favorites), [favorites]);

  useEffect(() => {
    if (savedView) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(n => n + 1);
    }, REFRESH_INTERVAL);
    return () => clearInterval(timer);
  }, [savedView]);

  useEffect(() => {
    if (savedView) return;
    const controller = new AbortController();
    const key = cacheKey(category, source);
    const snapshots = readStored('grapevine-feed-cache', {});
    const cached = !query ? snapshots?.[key] : null;
    setFeed(cached?.articles ? { ...cached, stale: true } : old => ({ ...old, articles: [] }));
    setLoading(true);
    setError('');

    getNews({ category, query, source, signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        setFeed(data);
        setLoading(false);
        if (!query && !data.stale) {
          const current = readStored('grapevine-feed-cache', {});
          const entries = Object.entries({ ...current, [key]: { ...data, articles: data.articles.slice(0, 60) } });
          storeValue('grapevine-feed-cache', Object.fromEntries(entries.slice(-12)));
        }
      })
      .catch(err => {
        if (err.name !== 'AbortError' && !controller.signal.aborted) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [category, query, source, revision, savedView]);

  const changeCategory = value => { setCategory(value); setQuery(''); setSavedView(false); setSource('all'); };
  const search = value => { setCategory('general'); setQuery(value.trim()); setSavedView(false); };
  const changeSource = value => { setSource(value); setSavedView(false); };
  const favoriteCurrent = () => setFavorites(items => toggleFavorite(items, category));
  const saveArticle = article => setBookmarks(items => toggleBookmark(items, article));
  const heading = savedView ? 'Saved articles' : query ? `Results for "${query}"` : category === 'general' ? 'Top stories' : category === 'us' ? 'U.S. news' : category[0].toUpperCase() + category.slice(1);
  const articles = savedView ? bookmarks : feed.articles;
  const savedUrls = new Set(bookmarks.map(item => item.url));

  return (
    <>
      <Navigation category={category} query={query} onCategoryChange={changeCategory} onSearch={search}
        darkMode={darkMode} onToggleTheme={() => setDarkMode(value => !value)}
        favorites={favorites} savedView={savedView} savedCount={bookmarks.length}
        onSaved={() => setSavedView(true)} />
      <main className="content-container">
        <section className="column-news" aria-busy={!savedView && loading}>
          <div className="section-heading">
            <div><p className="eyebrow">{savedView ? 'Your reading list' : 'Your daily briefing'}</p><h1>{heading}</h1></div>
            {!savedView && <div className="feed-actions">
              {!query && category !== 'general' && <button className="text-button" aria-pressed={favorites.includes(category)} onClick={favoriteCurrent}>{favorites.includes(category) ? '★ Favorited' : '☆ Favorite'}</button>}
              <button className="text-button" onClick={() => setRevision(n => n + 1)} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
            </div>}
          </div>
          {savedView ? <p className="source-note">Articles are saved in this browser. Open them at their original publishers or remove them from your reading list.</p> :
            <>
              <div className="feed-controls">
                <label className="source-filter">Publisher
                  <select value={source} onChange={event => changeSource(event.target.value)} aria-label="Filter by publisher">
                    <option value="all">All publishers</option>
                    {feed.sources.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <span className="source-note">{feed.updatedAt && `Updated ${formatTime(feed.updatedAt)} · `} Auto-refreshes every 5 min</span>
              </div>
              <p className="source-note">Headlines and images from their original publishers. Select a source or open any article to read the full story.</p>
              {!loading && (feed.stale || error && articles.length > 0) && <div className="feed-notice" role="status">Some headlines are cached. Newer articles will appear when the feed is available again.</div>}
              {!loading && feed.unavailableSources?.length > 0 && <p className="source-note" role="status">Currently unavailable: {feed.unavailableSources.join(', ')}. Other sources are still available.</p>}
            </>}
          {!savedView && loading && !articles.length ? <p className="status">Loading headlines…</p> :
            !savedView && error && !articles.length ? <div className="status" role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></div> :
            <News articles={articles} savedUrls={savedUrls} onSave={saveArticle} savedView={savedView} lead={!savedView && !query && category === 'general' && source === 'all'} />}
        </section>
        <aside className="column-weather"><Weather /></aside>
      </main>
      <footer className="site-footer">Grapevine · A personal news reader by Stephen Jacobs</footer>
    </>
  );
}
