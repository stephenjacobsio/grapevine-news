# Release workflow

Use short-lived feature branches and reviewed pull requests into `master`.
The shared Build and test workflow checks both builds, real PostgreSQL account
integration, release validation, and a two-service Compose smoke test. The
Render demo automatically deploys the passing default-branch commit, using
`PUBLIC_DEMO=1`; it does not publish a Docker image.

When a group of changes is ready for distribution, run **Actions → Release →
Run workflow** from `master`, choosing a semantic version such as `v1.1.0`.
Use patch for fixes, minor for new backward-compatible functionality, major
for breaking changes, and optional `-rc.1` for prereleases. An existing tag can
also trigger the workflow if it points to a tested commit on `master`.

The workflow tests the exact commit, creates or verifies an immutable annotated
tag, publishes the self-hosted Linux amd64/arm64 image, verifies the public
registry image and persistent Compose install, advances stable aliases only
forward, and creates a GitHub Release with a version-pinned Compose archive.
Prereleases never move stable aliases.

Before the first release, configure repository variable `DOCKERHUB_IMAGE`
with the Docker Hub namespace/repository and secrets `DOCKERHUB_USERNAME`
and `DOCKERHUB_TOKEN` with permission to publish that repository. Do not place
credentials in source. No image is published by ordinary pull requests or merges.

Users can extract the release archive, copy `.env.example` to `.env`, choose a
strong PostgreSQL password, and run `docker compose up -d`. To roll back,
choose the previous versioned image in `.env` and restart; first check database
schema compatibility and back up the Postgres volume. Revert a bad merge with
a tested PR rather than rewriting default-branch history.
