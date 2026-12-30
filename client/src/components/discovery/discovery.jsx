import React from 'react';
import News from '../news/news';
import ArticleTopics from '../article-topics/article-topics';
import { groupTrendingStories } from '../../utils/discovery.mjs';
import './discovery.css';

export function DiscoveryFilters({ dateRange, onDateRangeChange, sort, onSortChange, recommended = false }) {
  return (
    <div className="discovery-filters">
      <label className="source-filter">Date
        <select value={dateRange} onChange={event => onDateRangeChange(event.target.value)} aria-label="Filter by publication date">
          <option value="all">Any time</option>
          <option value="24h">Past 24 hours</option>
          <option value="3d">Past 3 days</option>
          <option value="7d">Past week</option>
        </select>
      </label>
      <label className="source-filter">Sort
        <select value={sort} onChange={event => onSortChange(event.target.value)} aria-label="Sort headlines">
          {recommended && <option value="recommended">Recommended</option>}
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>
    </div>
  );
}

export function TrendingStories({ articles, savedUrls, onSave, onRead, activeTopic, onTopicChange }) {
  const groups = groupTrendingStories(articles);
  const grouped = new Set(groups.flatMap(group => group.articles.map(article => article.url)));
  const ungrouped = articles.filter(article => !grouped.has(article.url));
  const read = article => onRead?.(article);
  const bookmark = article => (
    <button type="button" className="bookmark-button" aria-pressed={savedUrls.has(article.url)}
      aria-label={`${savedUrls.has(article.url) ? 'Remove saved article' : 'Save article'}: ${article.title}`}
      onClick={() => onSave(article)}>{savedUrls.has(article.url) ? '★' : '☆'}</button>
  );
  return (
    <div className="trending-feed">
      <p className="source-note">Compare similar headlines reported by multiple publishers in the available feeds. These suggested groups are not a ranking of global readership.</p>
      {groups.length === 0 && <p className="status">No closely matching multi-publisher coverage in this feed right now. Try All publishers or a broader date range.</p>}
      {groups.map(({ id, articles: coverage, publisherCount }) => {
        const lead = coverage[0];
        return (
          <article className="story-cluster" key={id}>
            <div className="cluster-intro">
              <div>
                <p className="eyebrow cluster-badge">{publisherCount} publishers · {coverage.length} articles</p>
                <p className="cluster-source">{lead.source?.name || 'News'}</p>
                <h2><a href={lead.url} target="_blank" rel="noopener noreferrer" onClick={() => read(lead)} onAuxClick={event => { if (event.button === 1) read(lead); }}>{lead.title}</a></h2>
                {lead.description && <p className="card-text">{lead.description}</p>}
                <ArticleTopics article={lead} activeTopic={activeTopic} onTopicChange={onTopicChange} />
              </div>
              <div className="cluster-image-area">
                {lead.urlToImage && <img src={lead.urlToImage} alt="" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />}
                {bookmark(lead)}
              </div>
            </div>
            <details className="cluster-coverage" open>
              <summary>More coverage ({coverage.length - 1})</summary>
              <ul>
                {coverage.slice(1).map(article => (
                  <li key={article.url}>
                    <div><p className="cluster-source">{article.source?.name || 'News'}</p>
                      <a href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => read(article)} onAuxClick={event => { if (event.button === 1) read(article); }}>{article.title}</a>
                      <ArticleTopics article={article} activeTopic={activeTopic} onTopicChange={onTopicChange} />
                    </div>
                    {bookmark(article)}
                  </li>
                ))}
              </ul>
            </details>
          </article>
        );
      })}
      {ungrouped.length > 0 && <><h2 className="other-headlines">Other headlines</h2><News articles={ungrouped} savedUrls={savedUrls} onSave={onSave} onRead={onRead} activeTopic={activeTopic} onTopicChange={onTopicChange} /></>}
    </div>
  );
}
