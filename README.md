# Grapevine News

Grapevine is a small React and Express news reader. Browse headlines by category, search available stories, open articles at their original publishers, and check a seven-day weather forecast.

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

- The default, key-free news provider reads BBC News and BBC Sport's published RSS headlines and embedded thumbnails, retaining publisher attribution and links to the original stories. Search filters the current category feeds, not the entire web. Intended for personal, non-commercial use; see [BBC feed terms](https://downloads.bbc.co.uk/usingthebbc/bbc_terms_of_use_19September2022english.pdf#page=20). Business use requires appropriate permission.
- Optional multi-publisher search and news via [NewsAPI](https://newsapi.org/): copy `.env.example` to `.env` and set `NEWS_API_KEY` using your own key. The key stays on the server. The free developer plan is for local development and testing only; production requires a suitable licensed plan. See [NewsAPI pricing](https://newsapi.org/pricing).
- Weather comes from [Open-Meteo](https://open-meteo.com/) with attribution. It starts with Los Angeles and only requests device location when you choose “Use my location.” The free weather endpoint is for non-commercial use.
- Previous credentials and the retired Dark Sky integration have been removed from the current source. Old keys should be revoked with their providers because repository history may still expose them.

## Checks

```sh
npm test
npm run build
```

GitHub Actions runs these on pull requests. The old Azure deployment workflow is disabled; no existing infrastructure is modified. If you deploy, use a Node.js host that can run the Express process, not static-only hosting. Set a provider-appropriate plan and environment variables before any production deployment.

## License

MIT. See [LICENSE](LICENSE).
