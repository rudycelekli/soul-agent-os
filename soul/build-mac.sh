#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
name=$(node -p "require('$repo/soul/brand.json').name")
work="${SOUL_BUILD_DIR:-$HOME/Library/Caches/soul-agent-os/mac}"
target="${TARGET:-/Applications/$name.app}"
mkdir -p "$work"
arch=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64)

verify_n8n() {
  codesign --verify --deep ${2:-} "$1"
  local team
  team=$(codesign -dv "$1" 2>&1 | sed -n 's/^TeamIdentifier=//p')
  if [ "$team" != "GRHFXT3RL9" ]; then
    echo "La app base no está firmada por n8n (equipo ${team:-ninguno}). Se detiene." >&2
    exit 1
  fi
}

if [ -n "${NOD_APP:-}" ]; then
  base="$NOD_APP"
  verify_n8n "$base"
else
  tag=$(gh release list -R n8n-io/nod --limit 30 --json tagName,isPrerelease,isDraft \
    -q '[.[] | select(.tagName | startswith("nod-v")) | select(.isDraft | not) | select(.isPrerelease | not)][0].tagName')
  echo "Última versión de escritorio: $tag"
  rm -rf "$work/dmg" && mkdir -p "$work/dmg"
  gh release download "$tag" -R n8n-io/nod --pattern "nod-$arch.dmg" --dir "$work/dmg" --clobber
  dmg=$(ls "$work"/dmg/*.dmg | head -1)
  mount=$(hdiutil attach -nobrowse -readonly "$dmg" 2>/dev/null | tail -1 | awk -F'\t' '{print $NF}')
  trap 'hdiutil detach -quiet "$mount" 2>/dev/null || true' EXIT
  verify_n8n "$mount/Nod.app" --strict
  rm -rf "$work/Nod.app"
  ditto --noqtn "$mount/Nod.app" "$work/Nod.app"
  hdiutil detach -quiet "$mount"
  trap - EXIT
  base="$work/Nod.app"
fi


source=$(node -p "require('$base/Contents/Resources/app/package.json').nodBuild.source")
echo "Código base: $source"

src="$work/source"
git -C "$repo" fetch -q upstream
if [ -d "$src" ]; then git -C "$src" checkout -q --force --detach "$source" && git -C "$src" clean -qfdx -e node_modules
else git -C "$repo" worktree add -q --detach "$src" "$source"; fi
rm -rf "$src/soul" && cp -R "$repo/soul" "$src/soul"
(cd "$src" && node soul/apply.mjs >/dev/null && pnpm install -s --frozen-lockfile && npx vite build --logLevel error \
  && node -e "import('./desktop/scripts/build-ui.mjs').then((m) => m.buildDesktopUI('$src/dist/desktop-ui'))")

app="$work/$name.app"
rm -rf "$app"
ditto "$base" "$app"
res="$app/Contents/Resources"

codesign -d --entitlements - --xml "$base" 2>/dev/null > "$work/entitlements.plist"
/usr/libexec/PlistBuddy -c "Add :com.apple.security.cs.disable-library-validation bool true" "$work/entitlements.plist" 2>/dev/null || true

for path in src dist/web docs/src/content/docs; do
  rm -rf "$res/engine/$path"
  mkdir -p "$(dirname "$res/engine/$path")"
  cp -R "$src/$path" "$res/engine/$path"
done
rm -rf "$res/engine/src/web"
for file in desktop/main/engine.mjs desktop/main/feedback.mjs desktop/main/system-certificates.mjs \
  desktop/main/onepassword.mjs desktop/runtime/index.mjs desktop/runtime/assets.mjs desktop/runtime/guest-config.mjs; do
  [ -f "$res/engine/$file" ] && cp "$src/$file" "$res/engine/$file"
done
for path in main preload; do rm -rf "$res/app/$path" && cp -R "$src/desktop/$path" "$res/app/$path"; done
rm -rf "$res/app/ui" && cp -R "$src/dist/desktop-ui" "$res/app/ui"
node -e "
const fs = require('fs'); const brand = require('$repo/soul/brand.json');
const file = '$res/app/package.json'; const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
pkg.productName = brand.name; pkg.description = brand.tagline;
pkg.nodBuild = { ...pkg.nodBuild, appUpdates: false };
fs.writeFileSync(file, JSON.stringify(pkg, null, 2));"

qlmanage -t -s 1024 -o "$work" "$repo/soul/assets/favicon.svg" >/dev/null 2>&1
iconset="$work/soul.iconset"
rm -rf "$iconset" && mkdir "$iconset"
for size in 16 32 64 128 256 512; do sips -z $size $size "$work/favicon.svg.png" --out "$iconset/icon_${size}x${size}.png" >/dev/null; done
cp "$work/favicon.svg.png" "$iconset/icon_512x512@2x.png"
iconutil -c icns -o "$res/electron.icns" "$iconset"

plist="$app/Contents/Info.plist"
for key in CFBundleName CFBundleDisplayName; do
  /usr/libexec/PlistBuddy -c "Set :$key $name" "$plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :$key string $name" "$plist"
done
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier os.soulagent.desktop" "$plist"
/usr/libexec/PlistBuddy -c "Set :NSMicrophoneUsageDescription $name uses your microphone when you record a voice message." "$plist" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Delete :NSHumanReadableCopyright" "$plist" 2>/dev/null || true

xattr -cr "$app"
frameworks="$app/Contents/Frameworks"
for helper in "$frameworks"/Nod\ Helper*.app; do
  old=$(basename "$helper" .app)
  new="${old/Nod Helper/$name Helper}"
  codesign -d --entitlements - --xml "$helper" 2>/dev/null > "$work/helper.plist" || true
  mv "$helper" "$frameworks/$new.app"
  mv "$frameworks/$new.app/Contents/MacOS/$old" "$frameworks/$new.app/Contents/MacOS/$new"
  for key in CFBundleExecutable CFBundleName; do /usr/libexec/PlistBuddy -c "Set :$key $new" "$frameworks/$new.app/Contents/Info.plist"; done
  /usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName $new" "$frameworks/$new.app/Contents/Info.plist" 2>/dev/null || true
  suffix=$(echo "${old#Nod Helper}" | tr -d ' ()' | tr '[:upper:]' '[:lower:]')
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier os.soulagent.desktop.helper${suffix:+.$suffix}" "$frameworks/$new.app/Contents/Info.plist"
  if [ -s "$work/helper.plist" ]; then
    /usr/libexec/PlistBuddy -c "Add :com.apple.security.cs.disable-library-validation bool true" "$work/helper.plist" 2>/dev/null || true
    codesign --force --sign - --options runtime --entitlements "$work/helper.plist" "$frameworks/$new.app"
  else
    codesign --force --sign - --options runtime "$frameworks/$new.app"
  fi
done
codesign --force --sign - --options runtime --entitlements "$work/entitlements.plist" "$app"
codesign --verify --deep --strict "$app"

dmg_name="soul-agent-os-$arch.dmg"
dmg_stage="$work/dmg-stage"
rm -rf "$dmg_stage" && mkdir -p "$dmg_stage"
ditto "$app" "$dmg_stage/$name.app"
ln -s /Applications "$dmg_stage/Applications"
rm -f "$work/$dmg_name"
hdiutil create -quiet -volname "$name" -srcfolder "$dmg_stage" -ov -format UDZO "$work/$dmg_name"
rm -rf "$dmg_stage"
echo "Instalador: $work/$dmg_name"

if [ "${INSTALL:-1}" = "1" ] && [ "$target" = "/Applications/$name.app" ]; then
  osascript -e "tell application id \"os.soulagent.desktop\" to quit" >/dev/null 2>&1 || true
  sleep 3
fi
if [ "${INSTALL:-1}" = "1" ]; then
  rm -rf "$target"
  ditto "$app" "$target"
fi
[ "${INSTALL:-1}" = "1" ] && echo "Listo: $target"
exit 0
