import React from 'react';
import Article from '../article/article';

export default function News({ articles, savedUrls, onSave, savedView, lead }) {
  if (!articles.length) return <p className="status">{savedView ? 'No saved articles yet. Select the star on a story to add it to your reading list.' : 'No matching headlines. Try another search or category.'}</p>;
  const selected = lead && articles.length > 2 ? articles[0] : null;
  const rest = selected ? articles.slice(1) : articles;
  return (
    <div className="news-feed">
      {selected && <Article article={selected} saved={savedUrls.has(selected.url)} onSave={onSave} featured />}
      <div className="article-list">{rest.map((article, index) => <Article key={`${article.url}-${index}`} article={article} saved={savedUrls.has(article.url)} onSave={onSave} />)}</div>
    </div>
  );
}
