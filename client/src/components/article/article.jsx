import React from 'react';
import ArticleTopics from '../article-topics/article-topics';
import TopicIllustration from './topic-illustration';
import './article.css';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default function Article({ article, saved, onSave, onRead, featured = false, historyView = false, onRemoveHistory, activeTopic, onTopicChange }) {
  return (
    <article className={`article-card${featured ? ' article-featured' : ''}`}>
      {article.urlToImage ? <img src={article.urlToImage} className="article-image" alt="" loading={featured ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} /> : __PUBLIC_DEMO__ ? <TopicIllustration article={article} /> : null}
      <div className="article-body">
        {featured && <p className="eyebrow">Featured story</p>}
        <div className="article-meta">
          <p className="publish-date">{/^https?:\/\//.test(article.source?.url || '') ? <a href={article.source.url} target="_blank" rel="noopener noreferrer">{article.source?.name || 'News'}</a> : (article.source?.name || 'News')}{formatDate(article.publishedAt) && ` · ${formatDate(article.publishedAt)}`}</p>
          <button type="button" className="bookmark-button" aria-pressed={saved} aria-label={`${saved ? 'Remove saved article' : 'Save article'}: ${article.title}`} title={saved ? 'Remove from saved' : 'Save article'} onClick={() => onSave(article)}>{saved ? '★' : '☆'}</button>
        </div>
        <h2><a href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => onRead?.(article)} onAuxClick={event => { if (event.button === 1) onRead?.(article); }}>{article.title}</a></h2>
        {article.description && <p className="card-text">{article.description}</p>}
        <ArticleTopics article={article} activeTopic={activeTopic} onTopicChange={onTopicChange} />
        {historyView && <p className="source-note">Opened {formatDate(article.readAt)} <button className="history-remove" type="button" onClick={() => onRemoveHistory(article.url)} aria-label={`Remove from history: ${article.title}`}>Remove</button></p>}
      </div>
    </article>
  );
}
