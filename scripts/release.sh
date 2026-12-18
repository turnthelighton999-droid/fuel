#!/bin/bash
# Build the Windows installer and (optionally) publish it as a GitHub release that Fuel's updater picks up.
# Usage: scripts/release.sh 1.1.0 "Release notes" [--publish]
set -euo pipefail
cd "$(dirname "$0")/.."
VER="$1"; NOTES="${2:-}"; PUBLISH="${3:-}"
node -e "const p=require('./package.json'); p.version='$VER'; require('fs').writeFileSync('package.json', JSON.stringify(p,null,2)+'\n');"
npx tsc --noEmit
npx vite build >/dev/null
rm -rf release
npx electron-builder --win dir --x64 >/dev/null
node scripts/set-icon.mjs release/win-unpacked/Fuel.exe
NS=$(ls -d ~/.cache/electron-builder/nsis-3*/nsis-3*-* | head -1)
(cd installer && NSISDIR="$NS" "$NS/linux/makensis" -V2 -DVERSION="$VER" fuel.nsi)
EXE="Fuel-Setup-$VER.exe"
SHA=$(sha256sum "release/$EXE" | cut -d' ' -f1)
node -e "require('fs').writeFileSync('release/latest.json', JSON.stringify({version:'$VER', file:'$EXE', sha256:'$SHA', notes: process.argv[1]}, null, 2))" "$NOTES"
echo "Built release/$EXE  sha256=$SHA"
if [ "$PUBLISH" = "--publish" ]; then
  gh release create "v$VER" "release/$EXE" release/latest.json --repo turnthelighton999-droid/fuel --title "Fuel $VER" --notes "$NOTES"
fi
