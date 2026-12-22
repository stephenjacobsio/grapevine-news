import React, { useEffect, useState } from 'react';
import Navigation from '../navigation/navigation';
import Weather from '../weather/weather';
import News from '../news/news';
import { getNews } from '../../services/news.service';
import './App.css';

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
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getNews({ category, query, signal: controller.signal })
      .then(data => { setArticles(data); setLoading(false); })
      .catch(err => {
        if (err.name !== 'AbortError') {
          setArticles([]); setError(err.message); setLoading(false);
        }
      });
    return () => controller.abort();
  }, [category, query, revision]);

  const changeCategory = value => { setCategory(value); setQuery(''); };
  const search = value => { setCategory('general'); setQuery(value.trim()); };
  const heading = query ? `Results for "${query}"` : category === 'general' ? 'Top stories' : category[0].toUpperCase() + category.slice(1);

  return (
    <>
      <Navigation category={category} query={query} onCategoryChange={changeCategory} onSearch={search} darkMode={darkMode} onToggleTheme={() => setDarkMode(value => !value)} />
      <main className="content-container">
        <section className="column-news" aria-busy={loading}>
          <div className="section-heading">
            <div><p className="eyebrow">Your daily briefing</p><h1>{heading}</h1></div>
            <button className="text-button" onClick={() => setRevision(n => n + 1)}>Refresh</button>
          </div>
          <p className="source-note">Browse headlines and read the full stories at their original publishers. Default feeds: <a href="https://www.bbc.com/news" target="_blank" rel="noreferrer">BBC News</a> and BBC Sport.</p>
          {loading ? <p className="status">Loading headlines…</p> : error ? <div className="status" role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></div> : <News articles={articles} />}
        </section>
        <aside className="column-weather"><Weather /></aside>
      </main>
      <footer className="site-footer">Grapevine · A personal news reader by Stephen Jacobs</footer>
    </>
  );
}
