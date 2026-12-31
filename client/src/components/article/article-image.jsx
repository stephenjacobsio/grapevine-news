import React, { useState } from 'react';

// URL must come from a publisher article. A blocked or broken image disappears
// with its credit and layout space; the story remains accessible as text.
function Photo({ article, featured, className }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <figure className={`article-media ${className || ''}`}>
    <img src={article.urlToImage} className="article-image" alt="" decoding="async" loading={featured ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    {article.imageCredit && <figcaption className="article-image-credit">{article.imageCredit}</figcaption>}
  </figure>;
}
export default function ArticleImage({ article, featured = false, className }) {
  if (!article.urlToImage) return null;
  return <Photo key={article.urlToImage} article={article} featured={featured} className={className} />;
}
