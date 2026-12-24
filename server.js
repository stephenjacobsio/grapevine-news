const express = require('express');
const path = require('node:path');
const { getNewsResult } = require('./services/news');
const { getWeather, DEFAULT_COORDINATES } = require('./services/weather');

function createApp({ news = getNewsResult, weather = getWeather } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()',
    });
    next();
  });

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

if (require.main === module) {
  const port = process.argv.includes('--dev') ? 3001 : Number(process.env.PORT || 3001);
  createApp().listen(port, () => {
    console.log(`Grapevine listening on port ${port}`);
    // Warm the default forecast while the app loads; do not request visitor location.
    getWeather(...DEFAULT_COORDINATES).catch(() => {});
  });
}

module.exports = { createApp };
