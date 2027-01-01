import React, { useEffect, useMemo, useState } from 'react';
import Navigation from '../navigation/navigation';
import Weather from '../weather/weather';
import News from '../news/news';
import categories from '../navigation/categories/categories';
import { DiscoveryFilters, TrendingStories } from '../discovery/discovery';
import { getNews } from '../../services/news.service';
import { readStored, storeValue, toggleBookmark, toggleFavorite } from '../../utils/preferences.mjs';
import { filterArticlesByTopic } from '../../utils/article-topics.mjs';
import { filterArticles } from '../../utils/discovery.mjs';
import { personalRequests, combinePersonalFeeds, recordArticleOpen } from '../../utils/personal-feed.mjs';
import './App.css';
import AccountGate from '../account/account-gate';
import { getBookmarks, saveBookmark, removeBookmark } from '../../services/account.service';

const REFRESH_INTERVAL = 5 * 60 * 1000;
const storedArray = key => {
  const value = readStored(key, []);
  return Array.isArray(value) ? value : [];
};

export default function App() {
  if (__PUBLIC_DEMO__) return <Reader />;
  return <AccountGate>{(account, initialBookmarks, signOut) => <Reader key={account?.id || 'guest'} account={account} initialBookmarks={initialBookmarks} signOut={signOut} />}</AccountGate>;
}

function Reader({ account = null, initialBookmarks = [], signOut = null }) {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('grapevine-theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    localStorage.setItem('grapevine-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const storageKey = base => account ? base + ':' + account.id : base;
  const [bookmarks, setBookmarks] = useState(() => account ? initialBookmarks : storedArray('grapevine-bookmarks'));
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [bookmarkError, setBookmarkError] = useState('');
  const [favorites, setFavorites] = useState(() => storedArray(storageKey('grapevine-favorites')));
  const [favoritePublishers, setFavoritePublishers] = useState(() => storedArray(storageKey('grapevine-favorite-publishers')));
  const [history, setHistory] = useState(() => storedArray(storageKey('grapevine-history')));
  useEffect(() => { if (!account) storeValue('grapevine-bookmarks', bookmarks); }, [bookmarks, account]);
  useEffect(() => storeValue(storageKey('grapevine-favorites'), favorites), [favorites, account]);
  useEffect(() => storeValue(storageKey('grapevine-favorite-publishers'), favoritePublishers), [favoritePublishers, account]);
  useEffect(() => storeValue(storageKey('grapevine-history'), history), [history, account]);
  const [view, setView] = useState('feed');
  const [category, setCategory] = useState('general');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [activeTopic, setActiveTopic] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [sort, setSort] = useState('newest');
  const [feed, setFeed] = useState({ articles: [], sources: [], stale: false, unavailableSources: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [showInterests, setShowInterests] = useState(false);
  const savedView = view === 'saved';
  const historyView = view === 'history';
  const personalView = view === 'personal';
  const trendingView = view === 'trending';
  const localView = savedView || historyView;
  const topicKey = personalView ? favorites.join(',') : '';
  const publisherKey = personalView ? favoritePublishers.join(',') : '';

  useEffect(() => {
    if (localView) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(n => n + 1);
    }, REFRESH_INTERVAL);
    return () => clearInterval(timer);
  }, [localView]);

  useEffect(() => {
    if (localView) return;
    const controller = new AbortController();
    const key = personalView ? null : `${category}:${source}`;
    const snapshots = readStored('grapevine-feed-cache', {});
    const cached = key && !query ? snapshots?.[key] : null;
    setFeed(cached?.articles ? { ...cached, stale: true } : old => ({ ...old, articles: [] }));
    setLoading(true);
    setError('');

    const loadNews = async () => {
      if (!personalView) return getNews({ category, query, source, signal: controller.signal });
      const topics = topicKey.split(',').filter(Boolean);
      const publishers = publisherKey.split(',').filter(Boolean);
      const requests = personalRequests(topics, publishers, source);
      const responses = await Promise.allSettled(requests.map(async pair => ({
        category: pair.category, data: await getNews({ ...pair, query: '', signal: controller.signal }),
      })));
      const successful = responses.filter(result => result.status === 'fulfilled').map(result => result.value);
      if (!successful.length) throw new Error('Your news feeds are temporarily unavailable.');
      const data = combinePersonalFeeds(successful, topics, publishers);
      data.stale ||= successful.length < responses.length;
      return data;
    };

    loadNews().then(data => {
      if (controller.signal.aborted) return;
      setFeed(data);
      setLoading(false);
      if (key && !query && !data.stale) {
        const current = readStored('grapevine-feed-cache', {});
        const entries = Object.entries({ ...current, [key]: { ...data, articles: data.articles.slice(0, 60) } });
        storeValue('grapevine-feed-cache', Object.fromEntries(entries.slice(-12)));
      }
    }).catch(err => {
      if (err.name !== 'AbortError' && !controller.signal.aborted) {
        setError(err.message);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [category, query, source, revision, localView, personalView, topicKey, publisherKey]);

  const changeView = value => { setView(value); setCategory('general'); setQuery(''); setSource('all'); setDateRange('all'); setSort(value === 'personal' ? 'recommended' : 'newest'); setShowInterests(false); setActiveTopic(''); };
  const toggleTopic = topic => setActiveTopic(current => current === topic ? '' : topic);
  const changeCategory = value => { changeView('feed'); setCategory(value); };
  const search = value => { changeView('feed'); setQuery(value.trim()); };
  const favoriteCurrent = () => setFavorites(items => toggleFavorite(items, category));
  const followPublisher = id => setFavoritePublishers(items => toggleFavorite(items, id));
  const saveArticle = async article => {
    if (!account) { setBookmarks(items => toggleBookmark(items, article)); return; }
    if (bookmarkBusy) return;
    setBookmarkBusy(true);setBookmarkError('');
    try {
      const result=bookmarks.some(item=>item.url===article.url) ? await removeBookmark(article.url) : await saveBookmark(article);
      setBookmarks(result.articles);
    } catch (err) { setBookmarkError(err.message); }
    finally { setBookmarkBusy(false); }
  };
  useEffect(()=>{
    if (!account || !savedView || bookmarkBusy) return;
    let active=true;
    getBookmarks().then(result=>{if(active)setBookmarks(result.articles);}).catch(err=>{if(active)setBookmarkError(err.message);});
    return ()=>{active=false;};
  },[account,savedView,bookmarkBusy]);
  const recordRead = article => setHistory(items => recordArticleOpen(items, article));
  const removeHistory = url => setHistory(items => items.filter(item => item.url !== url));
  const heading = savedView ? 'Saved articles' : historyView ? 'Reading history' : personalView ? 'For you' : trendingView ? 'Trending stories' : query ? `Results for "${query}"` : category === 'general' ? 'Top stories' : category === 'local' ? 'Local news' : category === 'us' ? 'U.S. news' : category[0].toUpperCase() + category.slice(1);
  const defaultSort = personalView ? 'recommended' : 'newest';
  const activeFilters = Number(source !== 'all') + Number(dateRange !== 'all') + Number(sort !== defaultSort);
  const articles = useMemo(() => {
    const visible = localView ? (savedView ? bookmarks : history) : filterArticles(feed.articles, { dateRange, sort, source });
    // Maintain recommendation rank without an O(n²) repeated array scan.
    const included = personalView && sort === 'recommended' ? new Set(visible) : null;
    const sorted = included ? feed.articles.filter(item => included.has(item)) : visible;
    return filterArticlesByTopic(sorted, activeTopic);
  }, [localView, savedView, bookmarks, history, feed.articles, dateRange, sort, source, personalView, activeTopic]);
  const savedUrls = useMemo(() => new Set(bookmarks.map(item => item.url)), [bookmarks]);

  return (
    <>
      <Navigation category={category} query={query} onCategoryChange={changeCategory} onSearch={search}
        darkMode={darkMode} onToggleTheme={() => setDarkMode(value => !value)}
        favorites={favorites} view={view} savedCount={bookmarks.length} onViewChange={changeView} account={account} onLogout={signOut} />
      {bookmarkError && <p className="account-global-error" role="alert">{bookmarkError}</p>}
      <main className="content-container">
        <section className="column-news" aria-busy={!localView && loading}>
          <div className="section-heading">
            <div><p className="eyebrow">{localView ? 'Your reading list' : 'Your daily briefing'}</p><h1>{heading}</h1></div>
            {view === 'feed' && !query && category !== 'general' && <button className="text-button" aria-pressed={favorites.includes(category)} onClick={favoriteCurrent}>{favorites.includes(category) ? '★ Following' : '☆ Follow topic'}</button>}
            {personalView && <button className="text-button" aria-expanded={showInterests} onClick={() => setShowInterests(value => !value)}>Manage interests</button>}
            {historyView && history.length > 0 && <button className="text-button" onClick={() => setHistory([])}>Clear history</button>}
          </div>
          {__PUBLIC_DEMO__ && <p className="source-note">Public demo · Official news and original photos where available.</p>}
          {view === 'feed' && category === 'local' && <div className="local-news-intro">
            <p>{__PUBLIC_DEMO__ ? 'Los Angeles County and nearby City of Los Angeles announcements.' : 'California and Los Angeles-area headlines.'}</p>
            <div className="local-news-links"><span>More official local news:</span>
              <a href="https://santaclarita.gov/news/" target="_blank" rel="noopener noreferrer">Santa Clarita ↗</a>
              <a href="https://lacounty.gov/newsroom/latest-news/news-releases/" target="_blank" rel="noopener noreferrer">LA County ↗</a>
            </div>
          </div>}
          {personalView && <>
            <p className="source-note">Follow topics and publishers to bring their latest headlines to the top of this feed. Other top stories stay available.</p>
            {(showInterests || (!favorites.length && !favoritePublishers.length)) && <div className="interest-panel">
              <h2>Topics</h2><div className="interest-list">{categories.map(label => <button key={label} className="text-button" aria-pressed={favorites.includes(label.toLowerCase())} onClick={() => setFavorites(items => toggleFavorite(items, label.toLowerCase()))}>{label}</button>)}</div>
              <h2>Publishers</h2><div className="interest-list">{feed.sources.map(item => <button key={item.id} className="text-button" aria-pressed={favoritePublishers.includes(item.id)} onClick={() => followPublisher(item.id)}>{item.name}</button>)}</div>
            </div>}
          </>}
          {localView ? <p className="source-note">{historyView ? 'Links you open from Grapevine appear here; this does not track time spent or activity on publisher websites.' : 'Save a headline to read later, then open it at the original publisher.'} {account && savedView ? 'Your saved articles are synced to your account.' : 'Your list is stored in this browser.'}</p> :
            <>
              <details className="filter-disclosure" key={view + ':' + category}>
                <summary className="filter-summary">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="var(--filter-control-bg)"/><circle cx="15" cy="17" r="2.5" fill="var(--filter-control-bg)"/></svg>
                  Filters{activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
                </summary>
              <div className="feed-controls">
                <label className="source-filter">Publisher
                  <select value={source} onChange={event => setSource(event.target.value)} aria-label="Filter by publisher">
                    <option value="all">All publishers</option>
                    {feed.sources.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                {source !== 'all' && <button className="text-button" aria-pressed={favoritePublishers.includes(source)} onClick={() => followPublisher(source)}>{favoritePublishers.includes(source) ? '★ Following' : '☆ Follow publisher'}</button>}
                <DiscoveryFilters dateRange={dateRange} onDateRangeChange={setDateRange} sort={sort} onSortChange={setSort} recommended={personalView} />
                {activeFilters > 0 && <button className="text-button" type="button" onClick={() => { setSource('all'); setDateRange('all'); setSort(defaultSort); }}>Reset filters</button>}
              </div>
              </details>
              {query && <p className="source-note">Search covers available headlines, not the entire web.</p>}
              {!loading && (feed.stale || error && articles.length > 0) && <div className="feed-notice" role="status">Some headlines are cached or unavailable. Newer articles will appear when the feed is available again.</div>}
              {!loading && feed.unavailableSources?.length > 0 && <details className="source-note source-status"><summary>{feed.unavailableSources.length} {feed.unavailableSources.length === 1 ? 'source' : 'sources'} temporarily unavailable</summary><p>{feed.unavailableSources.join(', ')}. Other sources are still available.</p></details>}
            </>}
          {activeTopic && <div className="active-topic-filter" role="status"><span>Showing {articles.length} {articles.length === 1 ? 'article' : 'articles'} tagged <strong>{activeTopic}</strong></span><button type="button" className="text-button" onClick={() => setActiveTopic('')}>Clear topic</button></div>}
          {!localView && loading && !articles.length ? <p className="status">Loading headlines…</p> :
            !localView && error && !articles.length ? <div className="status" role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></div> :
            trendingView ? <TrendingStories articles={articles} savedUrls={savedUrls} onSave={saveArticle} onRead={recordRead} activeTopic={activeTopic} onTopicChange={toggleTopic} /> :
            <News articles={articles} savedUrls={savedUrls} onSave={saveArticle} onRead={recordRead} activeTopic={activeTopic} onTopicChange={toggleTopic} savedView={savedView} historyView={historyView} onRemoveHistory={removeHistory} groupCoverage={source === 'all' && !localView} lead={view === 'feed' && !query && category === 'general' && source === 'all' && sort === 'newest'} />}
        </section>
        <aside className="column-weather">
          <Weather />
        </aside>
      </main>
      <footer className="site-footer">Grapevine · A personal news reader by Stephen Jacobs</footer>
    </>
  );
}
