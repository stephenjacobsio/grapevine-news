import React from 'react';
import Article from '../article/article';

export default function News({ articles }) {
  if (!articles.length) return <p className="status">No matching headlines. Try another search or category.</p>;
  return <div className="article-list">{articles.map((article, index) => <Article key={`${article.url}-${index}`} article={article} />)}</div>;
}
