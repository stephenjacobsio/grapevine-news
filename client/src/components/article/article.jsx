import React from 'react';
import ArticleTopics from '../article-topics/article-topics';
import ArticleImage from './article-image';
import './article.css';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default function Article({ article, saved, onSave, onRead, featured = false, historyView = false, onRemoveHistory, activeTopic, onTopicChange, coverage = [], savedUrls = new Set() }) {
  return (
    <article className={`article-card${featured ? ' article-featured' : ''}`}>
      <ArticleImage article={article} featured={featured} />
      <div className="article-body">
        {featured && <p className="eyebrow">Featured story</p>}
        <div className="article-meta">
          <p className="publish-date">{/^https?:\/\//.test(article.source?.url || '') ? <a href={article.source.url} target="_blank" rel="noopener noreferrer">{article.source?.name || 'News'}</a> : (article.source?.name || 'News')}{formatDate(article.publishedAt) && ` · ${formatDate(article.publishedAt)}`}{article.author && ` · ${article.author}`}{article.licenseUrl && <> · <a href={article.licenseUrl} target="_blank" rel="noopener noreferrer">License</a></>}</p>
          <button type="button" className="bookmark-button" aria-pressed={saved} aria-label={`${saved ? 'Remove saved article' : 'Save article'}: ${article.title}`} title={saved ? 'Remove from saved' : 'Save article'} onClick={() => onSave(article)}>{saved ? '★' : '☆'}</button>
        </div>
        <h2><a href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => onRead?.(article)} onAuxClick={event => { if (event.button === 1) onRead?.(article); }}>{article.title}</a></h2>
        {article.description && <p className="card-text">{article.description}</p>}
        <ArticleTopics article={article} activeTopic={activeTopic} onTopicChange={onTopicChange} />
        {coverage.length > 0 && <details className="story-more">
          <summary>More coverage ({coverage.length})</summary>
          <ul>{coverage.map(other => <li key={other.url}>
            <div><p>{other.source?.name || 'News'}</p><a href={other.url} target="_blank" rel="noopener noreferrer" onClick={() => onRead?.(other)} onAuxClick={event => { if (event.button === 1) onRead?.(other); }}>{other.title}</a></div>
            <button type="button" className="bookmark-button" aria-pressed={savedUrls.has(other.url)} aria-label={`${savedUrls.has(other.url) ? 'Remove saved article' : 'Save article'}: ${other.title}`} onClick={() => onSave(other)}>{savedUrls.has(other.url) ? '★' : '☆'}</button>
          </li>)}</ul>
        </details>}
        {historyView && <p className="source-note">Opened {formatDate(article.readAt)} <button className="history-remove" type="button" onClick={() => onRemoveHistory(article.url)} aria-label={`Remove from history: ${article.title}`}>Remove</button></p>}
      </div>
    </article>
  );
}
