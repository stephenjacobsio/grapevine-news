# Grapevine News

Grapevine is a lightweight, Google News-inspired news reader built with React and Express. It brings headlines from multiple publishers into a single, customizable interface, with links back to the original articles and a local weather forecast.

The project originally used a separate React client and Express server. It now uses a single npm project, with Vite for frontend development and production builds. No database, account, API key, Docker container, or cloud infrastructure is required for guest development; self-hosted Compose adds PostgreSQL accounts.

## Features

- Browse top stories and eight topic categories; filter by publisher and search available headlines.
- Live RSS news from mainstream, regional, international and official publishers, with attribution and genuine publisher-provided thumbnails where available.
- Featured story, compact responsive layout, and a light/dark theme. Actual article photos only, with text-only cards for missing or blocked images.
- Save articles to a read-later list, follow topics and publishers, and view your reading history.
- Personalized For you feed and Trending stories. Carefully matched multi-publisher coverage is collapsed into “More coverage” in the main feed without removing original links.
- Filter by publication date and sort by recency.
- Headlines refresh automatically every five minutes while the page is visible.
- Seven-day weather forecast, defaulting to Los Angeles, with optional device location.
- Server-side caching, deduplication, and graceful handling of unavailable feeds.

Guest bookmarks, interests, reading history, and theme preferences are stored in the current browser. Self-hosted accounts synchronize saved articles through PostgreSQL.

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

GitHub Actions runs these checks on pull requests. There is no automatic Azure deployment workflow. If you deploy, use a Node.js host that can run Express, not static-only hosting. Review publisher terms and use appropriate provider plans for your deployment.

## Troubleshooting

- **No headlines or weather:** Confirm that your connection can reach the upstream publishers or Open-Meteo. The UI may display cached data during temporary outages.
- **Port already in use:** Stop any previous Grapevine instance or other process using ports 5173 or 3001, then restart development mode.
- **API not responding:** Open `http://localhost:3001/api/health` and confirm it returns `{"status":"ok"}`.
- **Installation/build fails:** Check `node --version`, use the recommended Node.js version, and run `npm ci` from the project root.

## License

MIT. See [LICENSE](LICENSE).

## Public portfolio demo (Render)

The included `render.yaml` defines a **free** Node.js web service that builds the React client, starts Express, and deploys changes to `master` after GitHub Actions checks pass. It uses Render's provided port and `/api/health` for health checks. No paid service, database, API key or deploy token is needed for this version.

1. Connect Render to the GitHub repository and select **New → Blueprint**.
2. Select the repository and its `master` branch. Confirm the proposed service has the **Free** instance type; do not add a payment method or other resources.
3. Apply the Blueprint, then open the assigned HTTPS URL after the first deployment succeeds.

Render's free instance may sleep after inactivity; allow a minute for the first request. Review [free instance limitations](https://render.com/docs/free). Do not enable paid services. A future account-backed version can connect to PostgreSQL using a server-only `DATABASE_URL`; neither database nor login is implemented in this deployment.

Setting `PUBLIC_DEMO=1` at **both build and runtime** selects the public deployment profile. It displays attributed government agency news headlines (not commercial publisher feeds or NewsAPI), with narrower topic coverage and a fixed Los Angeles forecast supplied by the [National Weather Service](https://www.weather.gov/documentation/services-web-api). See the official [NASA](https://www.nasa.gov/rss-feeds/), [Federal Reserve](https://www.federalreserve.gov/feeds/feeds.htm), [USGS](https://www.usgs.gov/news/news-releases/national-news-releases) and [NIST](https://www.nist.gov/coo/nist-rss-feeds) news pages. Headlines link to the original agency releases. NASA and [NOAA](https://www.noaa.gov/rss-feeds) original credited photos and [DVIDS](https://www.dvidshub.net/about/faq) official article photo thumbnails load directly from first-party feed media URLs, with source attribution preserved and no image copying or article scraping. NOAA partner/third-party imagery and DVIDS graphics are excluded. The newest feed highlights a recent article with a genuine photo when available. Missing, unverified, third-party or broken images are text-only. See [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/). Normal local/personal mode continues to use publisher-provided thumbnails; no fabricated illustrations are used.

Preview the hosted configuration locally:

```sh
PUBLIC_DEMO=1 npm run build && PUBLIC_DEMO=1 npm start
```

### Local news and weather

Choose **Local** to see Los Angeles-area official headlines from the Mayor's Office and LA County Fifth District. Santa Clarita and LA County also have direct publisher links. These feeds contain announcements, not comprehensive local newspaper coverage. Unverified or unavailable article images are never substituted with illustrations.

The weather panel includes available rain probabilities, the next 12 forecast hours, wind and seven-day highs and lows. The public demo uses the National Weather Service Los Angeles forecast; a personal self-hosted instance uses Open-Meteo and optional browser location.

## Self-hosting with PostgreSQL

The same repository has two runtime profiles:

- **Public portfolio demo:** `PUBLIC_DEMO=1` at build and runtime. The demo remains database-free, has limited public-use feeds and browser-local bookmarks, and never enables account routes.
- **Self-hosted reader:** build without `PUBLIC_DEMO=1` and start with a PostgreSQL connection. Registration/login and per-account saved articles are enabled. All built-in providers and categories are available, subject to publisher terms and upstream availability. The self-hosted catalog includes BBC, Guardian, ABC, Fox, Washington Post, NBC, NPR, CBS, KPBS, CalMatters, Global Voices and the official demo sources. Publisher-supplied photos are used where available, with no dummy images. An eligible NewsAPI key is optional; its free developer plan is for local development/testing, not production.
- **Local development without PostgreSQL:** still works as a guest news reader with browser-local bookmarks.

Clone the source and start the two services:

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD to a strong unique password in .env.
docker compose up -d
```

Open `http://localhost:3001` (or your host's address on the trusted LAN); create an account to start saving articles. When using a published GitHub release bundle, extract it, copy its `.env.example` to `.env`, set the database password and run the same command. The bundle pins the Docker Hub image version. PostgreSQL is internal to Compose, with a persistent named volume; normal stop/restart preserves accounts and saved articles. Do not use `docker compose down -v` unless intentionally erasing the database.

For internet-facing hosting, terminate HTTPS at a trusted reverse proxy and set `COOKIE_SECURE=1` and `PUBLIC_ORIGIN=https://your-hostname.example` (exact origin, no trailing slash). Keep PostgreSQL private and use a strong password. Host this mode for your own trusted users and comply with publisher terms; it is not an unrestricted public news republication service. Existing browser-local bookmarks remain in that browser; accounts start with a separate saved-article list. Favorites and history are browser-local per account.

### Compose example

```yaml
services:
  grapevine:
    image: "${GRAPEVINE_IMAGE:?Set the released image tag in .env}"
    ports:
      - "3001:3001"
    environment:
      PUBLIC_DEMO: "0"
      PGHOST: postgres
      PGDATABASE: grapevine
      PGUSER: grapevine
      PGPASSWORD: "${POSTGRES_PASSWORD:?Set a strong database password}"
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_DB: grapevine
      POSTGRES_USER: grapevine
      POSTGRES_PASSWORD: "${POSTGRES_PASSWORD:?Set a strong database password}"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U grapevine -d grapevine"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped
volumes:
  postgres-data:
```

See the actual `compose.release.yml` for additional configuration. See [RELEASING.md](RELEASING.md) for the simple branch and release workflow.
