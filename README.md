# Grapevine News

Grapevine is a lightweight, Google News-inspired news reader built with React and Express. It brings headlines from multiple publishers into a single, customizable interface, with links back to the original articles and a local weather forecast.

The project originally used a separate React client and Express server. It now uses a single npm project, with Vite for frontend development and production builds. No database, account, API key, Docker container, or cloud infrastructure is required to run it locally.

## Features

- Browse top stories and eight topic categories; filter by publisher and search available headlines.
- Live RSS news from eight publishers, with attribution and publisher-provided thumbnails where available.
- Featured story, compact responsive layout, and a light/dark theme.
- Save articles to a read-later list, follow topics and publishers, and view your reading history.
- Personalized For you feed and Trending stories with grouped multi-publisher coverage.
- Filter by publication date and sort by recency.
- Headlines refresh automatically every five minutes while the page is visible.
- Seven-day weather forecast, defaulting to Los Angeles, with optional device location.
- Server-side caching, deduplication, and graceful handling of unavailable feeds.

Bookmarks, interests, reading history, and theme preferences are stored in the current browser. No account is required; cross-device sync is deferred.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, CSS |
| Backend | Node.js, Express |
| News | Publisher RSS feeds, RSS Parser, optional NewsAPI |
| Weather | Open-Meteo |
| Testing | Node.js built-in test runner |
| CI | GitHub Actions |

## Getting started

### Prerequisites

- Git
- Node.js 22.12 or newer (Node.js 24 recommended), with npm
- Internet access for live news and weather

### 1. Clone and install

```sh
git clone https://github.com/stephenjacobsio/grapevine-news.git
cd grapevine-news
npm ci
```

### 2. Start development mode

```sh
npm run dev
```

Open **http://localhost:5173** (or the Vite URL printed in the terminal). This command starts both the Vite frontend and Express API on port 3001. Vite proxies `/api` requests to Express and reloads the UI as you edit. Press Ctrl+C to stop both processes.

The default RSS feeds and weather work without a `.env` file.

### 3. Optional configuration

Copy `.env.example` to `.env` only if you want to configure optional services:

```sh
cp .env.example .env
```

| Variable | Purpose | Default |
| --- | --- | --- |
| `NEWS_API_KEY` | Optional additional news and search coverage through NewsAPI | Empty |
| `PORT` | Express listening port in production | `3001` |

Keep API keys on the server and never commit your `.env`. Development uses API port 3001 regardless of the production `PORT` setting in `.env`.

### Run a production build locally

```sh
npm run build
npm start
```

Open **http://localhost:3001**. Express serves the compiled frontend and API from a single port. If you have configured a different production port, use that instead.

## Project structure

```text
grapevine-news/
├── client/
│   ├── public/         # Static assets and fonts
│   ├── src/
│   │   ├── components/ # Navigation, news cards, weather, and main app
│   │   ├── services/   # Frontend API clients
│   │   └── utils/      # Browser preferences and bookmarks
│   └── vite.config.mjs
├── services/
│   ├── news.js         # Publisher feeds, normalization, and caching
│   └── weather.js      # Forecast retrieval and caching
├── scripts/dev.mjs     # Starts frontend and backend together
├── server.js          # Express routes and production static hosting
├── test/              # API, feed, discovery, weather, and preference tests
├── .env.example
└── package.json
```

### API overview

| Endpoint | Description |
| --- | --- |
| `GET /api/health` | Check that Express is running |
| `GET /api/news?category=general&source=all` | Retrieve news by category and publisher |
| `GET /api/news?queryString=weather` | Search available headlines |
| `GET /api/weather?latitude=34.05&longitude=-118.24` | Current conditions and seven-day forecast |

The React client calls Express rather than requesting each publisher directly. Express normalizes and caches data from upstream services. Weather is preloaded for the default location and cached server-side for ten minutes; the browser can show a recent default forecast immediately on return visits.

## News and weather

- Default news uses public publisher-provided RSS feeds from BBC News and BBC Sport, The Guardian, ABC News, Fox News, The Washington Post, NBC News, NPR and CBS News with headlines and embedded thumbnails, attribution and links to the original stories. Search filters the available feeds, not the entire web. Sources and individual category coverage vary with publisher availability. Missing sources are reported, and cached headlines may be displayed during temporary outages. Intended for personal, non-commercial use; publisher terms apply and business use may require permission. See [BBC](https://downloads.bbc.co.uk/usingthebbc/bbc_terms_of_use_19September2022english.pdf), [Guardian](https://www.theguardian.com/help/feeds), [ABC](https://abcnews.go.com/Site/page/rss-feeds-3520115), [Fox](https://www.foxnews.com/story/foxnews-com-rss-feeds), [Washington Post](https://www.washingtonpost.com/discussions/2021/01/01/rss-terms-service/) and [CBS](https://www.cbsnews.com/minnesota/news/cbs-minnesota-rss-feeds/) for feed information. Publishers without available first-party thumbnails will display text-only cards; no article scraping is used. CNN, Reuters, AP and the New York Times are not included as verified direct feeds; broader coverage is available with a suitable NewsAPI key.
- Optional multi-publisher search and news via [NewsAPI](https://newsapi.org/): copy `.env.example` to `.env` and set `NEWS_API_KEY` using your own key. The key stays on the server. The free developer plan is for local development and testing only; production requires a suitable licensed plan. See [NewsAPI pricing](https://newsapi.org/pricing).
- Weather comes from [Open-Meteo](https://open-meteo.com/) with attribution. It starts with Los Angeles and only requests device location when you choose “Use my location.” The free weather endpoint is for non-commercial use.
- Previous credentials and the retired Dark Sky integration have been removed from the current source. Old keys should be revoked with their providers because repository history may still expose them.

## Testing and building

```sh
npm test
npm run build
```

GitHub Actions runs these checks on pull requests and pushes to the production branch. Only a successful build, test and production-dependency audit on the default branch can trigger a deployment.

## Free hosting (Render)

Render's free Node web service can host both the built React client and the Express API at one HTTPS address. The included `render.yaml` describes the service.

1. Create a free Web Service from the GitHub repository. Select the default branch (currently `master`), Node.js 24, and the Free instance type.
2. Build: `npm ci --include=dev && npm run build`; start: `npm start`; health check: `/api/health`. Disable Render's own automatic deploys to avoid duplicate builds; GitHub Actions controls releases.
3. In the Render service settings, copy its deploy hook URL. In GitHub repository Settings → Secrets and variables → Actions, create the repository secret `RENDER_DEPLOY_HOOK_URL`. Never place the URL in source, workflow logs or screenshots.
4. Merge a pull request to the default branch, or manually run the Build, test and deploy workflow from Actions. It requests deployment of the exact tested commit. Verify the Render deploy status and health endpoint. If renaming the default branch to `main`, update the service's configured branch as well.

No NewsAPI credential, database, or payment method is needed for the default personal, non-commercial configuration. Free Render services sleep after 15 minutes of inactivity and may pause at usage limits; the first visit after inactivity may take around one minute. Browser-local preferences persist through redeployments. Publisher terms still apply; do not use the free API services for commercial use.

The server protects responses with a Content Security Policy, anti-framing and nosniff headers and a no-referrer policy. HTTPS is managed by Render. Review old credentials in Git history and revoke them at their original providers.

## Troubleshooting

- **No headlines or weather:** Confirm that your connection can reach the upstream publishers or Open-Meteo. The UI may display cached data during temporary outages.
- **Port already in use:** Stop any previous Grapevine instance or other process using ports 5173 or 3001, then restart development mode.
- **API not responding:** Open `http://localhost:3001/api/health` and confirm it returns `{"status":"ok"}`.
- **Installation/build fails:** Check `node --version`, use the recommended Node.js version, and run `npm ci` from the project root.

## License

MIT. See [LICENSE](LICENSE).
