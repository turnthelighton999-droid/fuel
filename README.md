# Fuel — diet, calorie and workout tracker

Desktop app for Windows built with Electron + React + TypeScript.

## Run from source
1. Install Node.js 20+ from nodejs.org
2. `npm install`
3. `npm start` — builds and opens the app

## Build the Windows installer (on Windows)
`npm run dist:win` → `release/Fuel Setup 1.0.0.exe`

## Where your data lives
`%APPDATA%\Fuel\data\fuel-data.json`, with daily backups (last 30 days) in `%APPDATA%\Fuel\data\backups`.
Uninstalling the app keeps your data.

## Structure
- `electron/` — window, safe file saving (atomic writes, backups), export/import dialogs
- `src/screens/` — Today, Food log, Workouts, Progress, Settings
- `src/foods.ts` — built-in food list (typical values per 100 g)
- `src/off.ts` — Open Food Facts search and barcode lookup
- `src/exercises.ts` — exercise library and starter routines
