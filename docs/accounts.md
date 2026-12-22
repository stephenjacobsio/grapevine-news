# Optional Google sign-in

Grapevine works without an account. Signed-in users can sync their own saved
articles, followed categories and publishers, and reading history across
browsers and devices. Guest data remains local until a successful sign-in
transfers it into the signed-in user's account. Theme stays browser-local.
Reading history is based on opening an article, not passive feed impressions.

## One-time Supabase and Google configuration

1. Create a Supabase project. In its SQL Editor, execute
   [`supabase/schema.sql`](../supabase/schema.sql). It creates per-user reading
   records and row-level security. Anonymous API clients have no access to these
   rows; signed-in users can access only their own rows.
2. In Supabase Authentication → Providers, configure Google. In Google Cloud's
   OAuth configuration, create a web OAuth client, enter Supabase's displayed
   callback URL as an authorized redirect URI (usually
   `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`), and copy the Google
   client ID and client secret into Supabase's Google provider configuration.
   Follow the [official Supabase Google setup guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
   for the consent-screen and publishing/testing requirements.
3. Configure Supabase Authentication → URL Configuration. Set the Site URL to
   the application URL, and allow its exact redirect URL, for example
   `http://localhost:5173/` for local testing. Add your actual HTTPS deployment
   URL before going live. Avoid unnecessarily broad redirect wildcards.
4. Copy the root `.env.example` to `.env` and set
   `VITE_SUPABASE_URL` to the project URL and
   `VITE_SUPABASE_PUBLISHABLE_KEY` to the project publishable key (or a legacy
   anon key). These two values are browser-visible. **Never use a Supabase
   service-role/secret key or the Google client secret here.** Keep those
   values in their provider dashboards. Vite reads the repo-root environment file.
5. Restart `npm run dev` (or rebuild before `npm start`). Choose Google sign-in,
   authorize the app, and verify that the browser returns to Grapevine.

## What to verify

- Save an article as a guest; sign in and confirm it appears in Saved.
- Open Grapevine in a second browser with the same Google account. Confirm
  that changes sync on sign-in and when a signed-in tab regains focus.
- Sign out and verify that account-only saved articles and history are not
  visible. Sign into another authorized test account: account lists must
  remain isolated.
- Test removing a bookmark, changing follows, and clearing reading history.
- Disconnect the network during a save: the app should report a sync error,
  keep recent unsynced changes in memory, and offer Retry. Do not close the
  tab until those changes are synced.

Google credentials and a hosted Supabase project are not bundled. A real
end-to-end OAuth test requires your own configured test project.
