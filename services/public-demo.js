// The hosted portfolio uses government-authored headlines, not the personal RSS
// publishers or the development-only NewsAPI plan. Only verified credited
// agency photos already embedded in the feed are displayed; no images are copied.
const { createNewsService } = require('./news');
const { localPublishers } = require('./local-news');
const { nasaFeedPhoto, noaaFeedPhoto, dvidsFeedPhoto } = require('./article-images');
const { createWeatherService, DEFAULT_COORDINATES } = require('./weather');

const source = (id, name, url, feed, topics) => ({
  id, name, url, includeImages: false,
  feeds: Object.fromEntries(['general', ...topics].map(topic => [topic, feed])),
});
const publishers = [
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

function createPublicNews(options = {}) {
  const service = createNewsService({
    ...options, config: publishers, ttlMs: 15 * 60 * 1000, timeoutMs: 10000,
  });
  // Do not allow even a configured development key to be used by the hosted demo.
  return query => service.getNewsResult({ ...query, key: '' });
}

function forecastIcon(label) {
  if (/thunder/i.test(label)) return '⛈️';
  if (/snow|sleet/i.test(label)) return '🌨️';
  if (/rain|showers/i.test(label)) return '🌧️';
  if (/partly|mostly sunny/i.test(label)) return '🌤️';
  if (/cloud|fog/i.test(label)) return '☁️';
  return '☀️';
}

async function fetchPublicForecast(latitude, longitude, fetchImpl) {
  const headers = { 'User-Agent': 'GrapevineNews/1.0 (+https://github.com/stephenjacobsio/grapevine-news)' };
  const read = async url => {
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Weather forecast temporarily unavailable');
    return response.json();
  };
  const { properties } = await read(`https://api.weather.gov/points/${latitude},${longitude}`);
  const forecast = new URL(properties.forecast);
  if (forecast.origin !== 'https://api.weather.gov' || !/^\/gridpoints\/[A-Z]+\/\d+,\d+\/forecast$/.test(forecast.pathname)) {
    throw new Error('Invalid forecast location');
  }
  let hourlyForecast;
  try { hourlyForecast = new URL(properties.forecastHourly); } catch { /* optional */ }
  const hourlyValid = hourlyForecast?.origin === 'https://api.weather.gov'
    && /^\/gridpoints\/[A-Z]+\/\d+,\d+\/forecast\/hourly$/.test(hourlyForecast.pathname);
  const [data, hourlyData] = await Promise.all([
    read(forecast.href), hourlyValid ? read(hourlyForecast.href).catch(() => null) : null,
  ]);
  const periods = data.properties?.periods;
  if (!periods?.length) throw new Error('Weather forecast temporarily unavailable');
  const precipitation = period => {
    const value = period?.probabilityOfPrecipitation?.value;
    return Number.isFinite(value) ? value : null;
  };
  const days = new Map();
  for (const period of periods) {
    const date = period.startTime.slice(0, 10);
    const day = days.get(date) || { date, high: null, low: null, precipitation: null, label: period.shortForecast, icon: forecastIcon(period.shortForecast) };
    day[period.isDaytime ? 'high' : 'low'] = period.temperature;
    const chance = precipitation(period);
    if (chance !== null) day.precipitation = Math.max(day.precipitation ?? 0, chance);
    days.set(date, day);
  }
  const hourly = (hourlyData?.properties?.periods || []).slice(0, 12).map(period => ({
    time: period.startTime, temperature: period.temperature, precipitation: precipitation(period),
    label: period.shortForecast, icon: forecastIcon(period.shortForecast), wind: period.windSpeed || null,
  }));
  const next = hourlyData?.properties?.periods?.[0] || periods[0];
  return {
    timezone: properties.timeZone,
    current: { temperature: next.temperature, label: next.shortForecast, icon: forecastIcon(next.shortForecast), precipitation: precipitation(next), wind: next.windSpeed || null },
    hourly,
    daily: [...days.values()].slice(0, 7),
  };
}

function createPublicWeather(options = {}) {
  const service = createWeatherService({ ...options, forecast: fetchPublicForecast });
  // The free public demo shows only Los Angeles: no location data or arbitrary
  // visitor coordinates are sent to an upstream provider.
  return () => service.getWeather(...DEFAULT_COORDINATES);
}

module.exports = { createPublicNews, createPublicWeather, publishers };
