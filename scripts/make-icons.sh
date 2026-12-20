#!/usr/bin/env bash
# Rasterize the lantern for native launchers, notifications and browser tabs.
set -euo pipefail
cd "$(dirname "$0")/.."
web=apps/web/public
mobile=apps/mobile/assets/images
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sed '/id="background"/d' apps/web/src/logo.svg > "$tmp/mark.svg"
magick -background none -density 384 apps/web/src/logo.svg -resize 1024 -strip PNG24:"$mobile/icon.png"
magick -background none -density 384 "$tmp/mark.svg" -resize 512 -strip PNG32:"$mobile/splash-icon.png"
magick -background none -density 384 scripts/lantern-mask.svg -resize 96 -strip PNG32:"$mobile/notification-icon.png"
for variant in foreground monochrome; do
  source="$tmp/mark.svg"
  if [[ "$variant" == monochrome ]]; then source=scripts/lantern-mask.svg; fi
  magick -background none -density 384 "$source" -resize 656 -gravity center -extent 1024x1024 -strip PNG32:"$mobile/android-icon-$variant.png"
done
magick "$mobile/icon.png" \( -size 1024x1024 xc:none -fill white -draw 'roundrectangle 0,0,1023,1023,220,220' \) -alpha off -compose CopyOpacity -composite -strip PNG32:apps/desktop/resources/icon.png
for size in 192 512; do
  magick "$mobile/icon.png" -resize "$size" -strip "$web/logo$size.png"
done
magick apps/desktop/resources/icon.png -resize 196 -strip "$web/favicon.png"
cp "$web/favicon.png" "$mobile/favicon.png"
magick "$web/favicon.png" -define icon:auto-resize=64,32,24,16 "$web/favicon.ico"
