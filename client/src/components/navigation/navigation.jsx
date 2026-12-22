import React, { useEffect, useState } from 'react';
import categories from './categories/categories';
import './navigation.css';

export default function Navigation({ category, query, onCategoryChange, onSearch, darkMode, onToggleTheme }) {
  const [search, setSearch] = useState(query);
  useEffect(() => setSearch(query), [query]);
  return (
    <header className="site-header">
      <div className="nav-container">
        <a className="logo-title" href="/" aria-label="Grapevine home">grapevine</a>
        <form className="search-form" onSubmit={event => { event.preventDefault(); onSearch(search); }}>
          <input aria-label="Search headlines" placeholder="Search headlines…" value={search} onChange={event => setSearch(event.target.value)} maxLength={120} />
          <button type="submit">Search</button>
        </form>
        <button className="theme-toggle" type="button" aria-label="Dark mode" aria-pressed={darkMode} onClick={onToggleTheme}>
          <span aria-hidden="true">{darkMode ? '☀' : '☾'}</span> <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>
      </div>
      <nav className="categories" aria-label="News categories">
        {['Top stories', ...categories].map(label => {
          const value = label === 'Top stories' ? 'general' : label.toLowerCase();
          return <button key={value} aria-pressed={!query && category === value} onClick={() => { setSearch(''); onCategoryChange(value); }}>{label}</button>;
        })}
      </nav>
    </header>
  );
}
