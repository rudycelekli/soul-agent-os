#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

upstream_url="https://github.com/n8n-io/nod.git"
git remote get-url upstream >/dev/null 2>&1 || git remote add upstream "$upstream_url"

if [ -n "$(git status --porcelain)" ]; then
  echo "Hay cambios sin guardar. Haz commit o descártalos antes de sincronizar." >&2
  exit 1
fi

git fetch upstream main
target=$(git rev-parse upstream/main)
current=$(git log -1 --format=%B | sed -n 's/^Upstream: //p')
if [ "$target" = "$current" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "Ya está al día con la última versión."
  exit 0
fi

orig=$(git rev-parse HEAD)
restore() {
  git reset -q --hard "$orig"
  echo "La sincronización falló. Se dejó todo como estaba en $orig." >&2
}
trap restore ERR

keep=$(mktemp -d)
cp -R soul "$keep/soul"
[ -d .github/workflows ] && mkdir -p "$keep/workflows" && cp .github/workflows/soul-*.yml "$keep/workflows/" 2>/dev/null || true

git reset --hard "$target"
rm -rf soul && cp -R "$keep/soul" soul
if [ -d "$keep/workflows" ]; then mkdir -p .github/workflows && cp "$keep"/workflows/*.yml .github/workflows/; fi
rm -rf "$keep"

node soul/apply.mjs

git add -A
git commit -q -m "Soul Agent OS branding" -m "Upstream: $target"
trap - ERR
echo "Sincronizado con la versión $target."

if [ "${PUSH:-0}" = "1" ] && git remote get-url origin >/dev/null 2>&1; then
  git push --force-with-lease origin HEAD:main
fi
