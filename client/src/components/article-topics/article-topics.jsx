import React from 'react';
import { getArticleTopics } from '../../utils/article-topics.mjs';
import './article-topics.css';

export default function ArticleTopics({ article, activeTopic, onTopicChange }) {
  return (
    <div className="article-topics" role="group" aria-label="Article topics">
      {getArticleTopics(article).map(topic => (
        <button key={topic} type="button" className="topic-pill"
          aria-pressed={activeTopic === topic} onClick={() => onTopicChange(topic)}>
          {topic}
        </button>
      ))}
    </div>
  );
}
