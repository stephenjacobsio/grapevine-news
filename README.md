# Grapevine News

Grapevine is a small React and Express news reader. Browse headlines from multiple publishers, filter by category or source, search available stories, save articles and pin favorite categories. Check a seven-day weather forecast, and switch between light and dark mode.

The original app's React/Express layout has been retained and updated to a single npm project using React and Vite. There is no database or cloud service required.

## Run locally

Requires Node.js 22.12+ (Node.js 24 recommended).

```sh
npm ci
npm run dev
```

Open the Vite URL shown in the terminal (normally http://localhost:5173). Vite forwards API requests to Express on port 3001.

To run the production build on a single port:

```sh
npm run build
npm start
```

Open http://localhost:3001.

## News and weather

- Default news uses public publisher-provided RSS feeds from BBC News and BBC Sport, The Guardian, ABC News, Fox News, The Washington Post, NBC News, NPR and CBS News with headlines and embedded thumbnails, attribution and links to the original stories. Search filters the available feeds, not the entire web. Sources and individual category coverage vary with publisher availability. Missing sources are reported, and cached headlines may be displayed during temporary outages. Intended for personal, non-commercial use; publisher terms apply and business use may require permission. See [BBC](https://downloads.bbc.co.uk/usingthebbc/bbc_terms_of_use_19September2022english.pdf), [Guardian](https://www.theguardian.com/help/feeds), [ABC](https://abcnews.go.com/Site/page/rss-feeds-3520115), [Fox](https://www.foxnews.com/story/foxnews-com-rss-feeds), [Washington Post](https://www.washingtonpost.com/discussions/2021/01/01/rss-terms-service/) and [CBS](https://www.cbsnews.com/minnesota/news/cbs-minnesota-rss-feeds/) for feed information. Publishers without available first-party thumbnails will display text-only cards; no article scraping is used. CNN, Reuters, AP and the New York Times are not included as verified direct feeds; broader coverage is available with a suitable NewsAPI key.
- Optional multi-publisher search and news via [NewsAPI](https://newsapi.org/): copy `.env.example` to `.env` and set `NEWS_API_KEY` using your own key. The key stays on the server. The free developer plan is for local development and testing only; production requires a suitable licensed plan. See [NewsAPI pricing](https://newsapi.org/pricing).
- Weather comes from [Open-Meteo](https://open-meteo.com/) with attribution. It starts with Los Angeles and only requests device location when you choose “Use my location.” The free weather endpoint is for non-commercial use.
- Previous credentials and the retired Dark Sky integration have been removed from the current source. Old keys should be revoked with their providers because repository history may still expose them.

## Personalization and refresh

Star an article to save its link and headline to the **Saved** tab; favorite a category to pin it near the start of navigation. Publisher filtering, a featured lead story, and responsive two-column layouts make the feed easier to scan. Saved articles, favorite categories and theme preferences are stored in the current browser, not a remote account. Headlines refresh every five minutes while the reader is visible. A limited browser cache is available for previously visited feeds if the server is temporarily unreachable; cached stories are labeled.

## Checks

```sh
npm test
npm run build
```

GitHub Actions runs these on pull requests. The old Azure deployment workflow is disabled; no existing infrastructure is modified. If you deploy, use a Node.js host that can run the Express process, not static-only hosting. Set a provider-appropriate plan and environment variables before any production deployment.

## License

MIT. See [LICENSE](LICENSE).
