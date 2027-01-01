const { localPublishers } = require('./local-news');
const { nasaFeedPhoto, noaaFeedPhoto, dvidsFeedPhoto } = require('./article-images');

const source = (id, name, url, feed, topics) => ({
  id, name, url, includeImages: false,
  feeds: Object.fromEntries(['general', ...topics].map(topic => [topic, feed])),
});
const publicPublishers = [
  { ...source('nasa', 'NASA', 'https://www.nasa.gov/news-release/', 'https://www.nasa.gov/rss/dyn/breaking_news.rss', ['science', 'technology']), feedPhoto: nasaFeedPhoto },
  { ...source('noaa', 'NOAA', 'https://www.noaa.gov/', 'https://www.noaa.gov/rss.xml', ['science', 'us']), feedPhoto: noaaFeedPhoto },
  { ...source('dvids', 'Defense Visual Information Distribution Service', 'https://www.dvidshub.net/news', 'https://www.dvidshub.net/rss/news', ['us']), feedPhoto: dvidsFeedPhoto },
  source('federal-reserve', 'Federal Reserve', 'https://www.federalreserve.gov/newsevents.htm', 'https://www.federalreserve.gov/feeds/press_all.xml', ['business', 'us']),
  source('usgs', 'U.S. Geological Survey', 'https://www.usgs.gov/news/news-releases/national-news-releases', 'https://www.usgs.gov/news/national-news-release/feed', ['science', 'us']),
  { id: 'nist', name: 'NIST', url: 'https://www.nist.gov/news-events/news', includeImages: false,
    feeds: { general: 'https://www.nist.gov/news-events/news/rss.xml', science: 'https://www.nist.gov/news-events/news/rss.xml',
      technology: 'https://www.nist.gov/news-events/information%20technology/rss.xml', health: 'https://www.nist.gov/news-events/health/rss.xml' } },
  ...localPublishers,
];

module.exports = { publicPublishers };
