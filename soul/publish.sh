#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
public="${SOUL_PUBLIC_REPO:-nachodev10/soul-agent}"
work="${SOUL_BUILD_DIR:-$HOME/Library/Caches/soul-agent-os}"
site="$work/public-site"

if [ -d "$site/.git" ]; then
  git -C "$site" fetch -q origin
  git -C "$site" reset -q --hard origin/main
else
  rm -rf "$site"
  gh repo clone "$public" "$site" -- -q
fi

node --test "$repo/soul/site/build.test.mjs" >/dev/null || { echo "Las pruebas de la web fallaron. No se publicó nada." >&2; exit 1; }
SOUL_SITE_URL="${SOUL_SITE_URL:-https://nachodev10.github.io/soul-agent/}" node "$repo/soul/site/build.mjs"

find "$site" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R "$repo/soul/site/dist/." "$site/"
cp "$repo"/soul/public/README*.md "$site/"
cp "$repo/LICENSE" "$site/LICENSE"

git -C "$site" add -A
if git -C "$site" diff --cached --quiet; then
  echo "La web ya estaba al día."
else
  git -C "$site" -c core.hooksPath=/dev/null commit -q -m "Update Soul website"
  git -C "$site" push -q origin HEAD:main
  echo "Web publicada."
fi

if [ "${RELEASE:-0}" = "1" ]; then
  dmg="$work/mac/soul-agent-os-arm64.dmg"
  [ -f "$dmg" ] || { echo "Falta el instalador. Corre primero: INSTALL=0 soul/build-mac.sh" >&2; exit 1; }
  mount=$(hdiutil attach -nobrowse -readonly "$dmg" 2>/dev/null | tail -1 | awk -F'\t' '{print $NF}')
  version=$(defaults read "$mount/Soul Agent OS.app/Contents/Info.plist" CFBundleShortVersionString)
  hdiutil detach -quiet "$mount"
  tag="v$version"
  build="${SOUL_BUILD_ID:-$(git -C "$repo" rev-parse HEAD)}"
  notes=$(mktemp)
  cat "$repo/soul/public/release-notes.md" > "$notes"
  printf '\n<!-- soul-build: %s -->\n' "$build" >> "$notes"
  if gh release view "$tag" -R "$public" >/dev/null 2>&1; then
    gh release upload "$tag" "$dmg" -R "$public" --clobber
    gh release edit "$tag" -R "$public" --notes-file "$notes" --latest
  else
    gh release create "$tag" "$dmg" -R "$public" --title "Soul Agent OS $version" \
      --notes-file "$notes" --latest
  fi
  rm -f "$notes"
  echo "Instalador publicado: https://github.com/$public/releases/tag/$tag"
fi
