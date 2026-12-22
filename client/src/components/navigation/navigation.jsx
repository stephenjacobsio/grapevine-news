import React, { useEffect, useState } from 'react';
import categories from './categories/categories';
import './navigation.css';

export default function Navigation({ category, query, onCategoryChange, onSearch, darkMode, onToggleTheme, favorites = [], view, savedCount, onViewChange = () => {}, account = { configured: false } }) {
  const [search, setSearch] = useState(query);
  useEffect(() => setSearch(query), [query]);
  const favoriteLabels = categories.filter(label => favorites.includes(label.toLowerCase()));
  const otherLabels = categories.filter(label => !favorites.includes(label.toLowerCase()));
  return (
    <header className="site-header">
      <div className="nav-container">
        <a className="logo-title" href="/" aria-label="Grapevine home">grapevine</a>
        <form className="search-form" role="search" onSubmit={event => { event.preventDefault(); onSearch(search); }}>
          <input aria-label="Search headlines" placeholder="Search headlines…" value={search} onChange={event => setSearch(event.target.value)} maxLength={120} />
          <button type="submit" aria-label="Search" title="Search headlines">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.3 4.3" />
            </svg>
          </button>
        </form>
        <div className="header-actions">
        <button className="theme-toggle" type="button" aria-label="Dark mode" aria-pressed={darkMode} onClick={onToggleTheme}>
          <span aria-hidden="true">{darkMode ? '☀' : '☾'}</span> <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>
        {account.user ? <button type="button" className="account-toggle" onClick={account.signOut} title="Sign out" disabled={account.accountLoading}>Sign out</button> :
          <button type="button" className="account-toggle" onClick={account.signIn} disabled={account.accountLoading || !account.configured} title={account.configured ? "Sign in with Google" : "Configure Supabase to enable Google sign-in"}>{account.accountLoading ? 'Connecting…' : 'Sign in with Google'}</button>}
        </div>
      </div>
      <nav className="categories" aria-label="News categories">
        <button aria-pressed={view === 'personal'} onClick={() => { setSearch(''); onViewChange('personal'); }}>For you</button>
        <button aria-pressed={view === 'trending'} onClick={() => { setSearch(''); onViewChange('trending'); }}>Trending</button>
        {['Top stories', ...favoriteLabels, ...otherLabels].map(label => {
          const value = label === 'Top stories' ? 'general' : label.toLowerCase();
          return <button key={value} aria-pressed={view === "feed" && !query && category === value} onClick={() => { setSearch(''); onCategoryChange(value); }}>{favorites.includes(value) && <span aria-hidden="true">★ </span>}{label}</button>;
        })}
        <button className="saved-tab" aria-pressed={view === 'saved'} onClick={() => onViewChange('saved')}>Saved <span className="saved-count">{savedCount}</span></button>
        <button aria-pressed={view === 'history'} onClick={() => onViewChange('history')}>History</button>
      </nav>
    </header>
  );
}
