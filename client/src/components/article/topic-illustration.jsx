import React from 'react';
import { getArticleTopics } from '../../utils/article-topics.mjs';

// Original geometric illustrations, deliberately not photographs or publisher logos.
const illustrations = {
  Space: ['space', 'M8 35c12-16 32-23 48-13M12 44c8-3 27-2 42 9M32 10v14M25 17h14M44 35a11 11 0 1 0-22 0 11 11 0 0 0 22 0'],
  Technology: ['technology', 'M20 20h24v24H20zM26 26h12v12H26zM10 27h10M44 27h10M10 37h10M44 37h10M27 10v10M37 10v10M27 44v10M37 44v10'],
  Economy: ['economy', 'M12 47h40M16 42V29M27 42V22M38 42V31M49 42V14M15 22l12-8 11 6 12-10'],
  'Climate & Earth': ['earth', 'M32 12a20 20 0 1 0 0 40 20 20 0 0 0 0-40zM12 32h40M32 12c-8 8-8 32 0 40M32 12c8 8 8 32 0 40M17 21h30M17 43h30'],
  Health: ['health', 'M12 33h12l5-13 8 26 5-13h10M32 9a23 23 0 1 0 0 46 23 23 0 0 0 0-46z'],
  Science: ['science', 'M29 10h9M31 10v18L15 50c-2 3 0 5 3 5h28c3 0 5-2 3-5L35 28V10M24 39h17M27 47h1M37 49h1'],
  News: ['news', 'M14 14h36v36H14zM21 22h22M21 29h22M21 36h11M21 43h11M38 36h5v7h-5z'],
};

export default function TopicIllustration({ article }) {
  const [topic] = getArticleTopics(article);
  const [style, path] = illustrations[topic] || illustrations.News;
  return (
    <div className={`article-image topic-illustration topic-illustration--${style}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d={path} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
