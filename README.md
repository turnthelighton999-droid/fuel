# Fuel — diet, calorie and workout tracker

Runs as a **web app** (iPhone, Android, PC — install from the browser) and as a Windows desktop app.

## Web / iPhone app
Hosted on GitHub Pages: https://turnthelighton999-droid.github.io/fuel/
- iPhone: open in Safari → Share → **Add to Home Screen**
- PC: open in Edge or Chrome → **Install** icon in the address bar
Every push to `main` rebuilds and publishes it (`.github/workflows/pages.yml`); installed copies update on next open.

## Sync
Supabase (free tier). Each item is a row in `fuel_records`, synced record by record with newest-edit-wins.
Project URL and publishable key live in `src/config.ts`; row-level security keeps each account's data private.

## Develop
- `npm install`
- Web: `FUEL_WEB=1 npx vite` — Desktop: `npm start`
- Sync tests: see `test/sync/`

## Windows desktop app
Bump `version` in `package.json` on `main` and `.github/workflows/release.yml` builds the installer and publishes a release.

Packaged-food data © Open Food Facts contributors (ODbL).
