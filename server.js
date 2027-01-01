const express = require('express');
const path = require('node:path');
const { getNewsResult } = require('./services/news');
const { getWeather, DEFAULT_COORDINATES } = require('./services/weather');
const { createPublicNews, createPublicWeather } = require('./services/public-demo');
const { createPool, createAccountStore, createAccountRouter } = require('./services/accounts');

const publicDemo = process.env.PUBLIC_DEMO === '1';
const defaultNews = publicDemo ? createPublicNews() : getNewsResult;
const defaultWeather = publicDemo ? createPublicWeather() : getWeather;

function createApp({ news = defaultNews, weather = defaultWeather, accountStore = null, accountOptions = {} } = {}) {
  const app = express();
  app.disable('x-powered-by');

  if (accountStore && !publicDemo) app.use('/api/account', createAccountRouter(express, accountStore, accountOptions));
  else app.get('/api/account', (_req, res) => res.json({ enabled: false }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  const serveNews = async (req, res) => {
    const category = req.query.category || 'general';
    const query = req.query.queryString || '';
    const source = req.query.source || 'all';
    if (typeof category !== 'string' || typeof query !== 'string' || query.length > 120 || typeof source !== 'string' || source.length > 50) {
      return res.status(400).json({ error: 'Invalid news query' });
    }
    try {
      res.json(await news({ category, query: query.trim(), source }));
    } catch (error) {
      res.status(error instanceof RangeError ? 400 : 502).json({ error: error instanceof RangeError ? error.message : 'News is temporarily unavailable. Please try again.' });
    }
  };
  app.get('/api/news', serveNews);
  app.get('/api/news/category', serveNews);
  app.get('/api/news/search', serveNews);

  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.latitude ?? 34.052235);
    const lon = Number(req.query.longitude ?? -118.243683);
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      return res.status(400).json({ error: 'Invalid coordinates' });
    }
    try {
      res.json(await weather(lat, lon));
    } catch {
      res.status(502).json({ error: 'Weather is temporarily unavailable. Please try again.' });
    }
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API route' }));
  app.use(express.static(path.join(__dirname, 'client', 'build')));
  return app;
}

async function start() {
  const port = process.argv.includes('--dev') ? 3001 : Number(process.env.PORT || 3001);
  // Public demo must never expose private account endpoints, regardless of DB environment.
  const pool = !publicDemo && (process.env.DATABASE_URL || process.env.PGHOST) ? createPool() : null;
  try {
    const accountStore = pool ? await createAccountStore(pool) : null;
    const app = createApp({ accountStore, accountOptions: { secure: process.env.COOKIE_SECURE === '1', publicOrigin: process.env.PUBLIC_ORIGIN || '' } });
    const server = app.listen(port, () => {
      console.log(`Grapevine listening on port ${port}`);
      defaultWeather(...DEFAULT_COORDINATES).catch(() => {});
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => pool?.end().finally(() => process.exit(0)) || process.exit(0)));
  } catch (error) {
    console.error('Grapevine startup failed', error.code || error.name);
    await pool?.end();
    process.exitCode = 1;
  }
}

if (require.main === module) start();
module.exports = { createApp };
