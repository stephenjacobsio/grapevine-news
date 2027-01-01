import React, { useMemo } from 'react';
import { groupFeedArticles, featuredStoryIndex } from '../../utils/discovery.mjs';
import Article from '../article/article';

export default function News({ articles, savedUrls, onSave, onRead, savedView, historyView, onRemoveHistory, lead, activeTopic, onTopicChange, groupCoverage = false }) {
  const items = useMemo(() => groupCoverage && !savedView && !historyView ? groupFeedArticles(articles) : articles.map(article => ({ article, coverage: [] })), [articles, groupCoverage, savedView, historyView]);
  if (!items.length) return <p className="status">{savedView ? 'No saved articles yet. Select the star on a story to add it to your reading list.' : historyView ? 'No reading history yet. Headlines you open from Grapevine will appear here.' : 'No matching headlines. Try another search or category.'}</p>;
  const selectedIndex = lead ? featuredStoryIndex(items) : -1;
  const selected = items[selectedIndex];
  const rest = selected ? items.filter((_, index) => index !== selectedIndex) : items;
  return (
    <div className="news-feed">
      {selected && <Article article={selected.article} coverage={selected.coverage} savedUrls={savedUrls} saved={savedUrls.has(selected.article.url)} onSave={onSave} onRead={onRead} activeTopic={activeTopic} onTopicChange={onTopicChange} featured />}
      <div className="article-list">{rest.map(({ article, coverage }) => <Article key={article.url} article={article} coverage={coverage} savedUrls={savedUrls} saved={savedUrls.has(article.url)} onSave={onSave} onRead={onRead} activeTopic={activeTopic} onTopicChange={onTopicChange} historyView={historyView} onRemoveHistory={onRemoveHistory} />)}</div>
    </div>
  );
}
