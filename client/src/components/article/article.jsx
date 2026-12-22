import React from 'react';
import './article.css';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default function Article({ article }) {
  return (
    <article className="article-card">
      {article.urlToImage && <img src={article.urlToImage} className="article-image" alt="" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />}
      <div className="article-body">
        <p className="publish-date">{article.source.name}{formatDate(article.publishedAt) && ` · ${formatDate(article.publishedAt)}`}</p>
        <h2><a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a></h2>
        {article.description && <p className="card-text">{article.description}</p>}
      </div>
    </article>
  );
}
