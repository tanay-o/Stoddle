#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Makes every app icon and launch image from assets/brand/logo.png: three brushed readers on a
# brushed disc, on black (0.12.0). Every icon and image shows the readers alone, cut out of the
# disc with their ring of strokes: the home-screen icons in black on the brand paper, edge to edge,
# with no disc border and no black (2026-12-04, at the user's request); the launch screens and the
# in-app logo in black on paper, white on dark paper.
# The logo is reserved (TRADEMARKS.md): forks replace it before shipping.
#   scripts/make-icons.sh
# Needs ImageMagick 7 (`magick`). Run it again whenever the logo changes, and commit the results.
set -euo pipefail

# docs/DESIGN.md's paper and its dark sepia twin (src/ui/theme.ts).
paper="#EFE6D2"
night="#1C1915"
# The disc's yellow in the drawing, as grey: everything this light or lighter is the disc.
disc_grey="84.5%"
# How much of a home-screen icon's visible side the readers' square takes, in percent. Their ring is
# round, so it sits inside iOS's rounded square and Android's circle with room to spare.
icon_share=80

root="$(cd "$(dirname "$0")/.." && pwd)"
logo="$root/assets/brand/logo.png"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

ios="$root/ios/Stoddle/Images.xcassets"
res="$root/android/app/src/main/res"
app="$root/src/ui/assets"

# The logo in grey, white disc: for cutting out the readers.
magick "$logo" -background black -alpha remove -alpha off -colorspace gray -level "0,$disc_grey" \
  "$work/grey.png"

# The disc cut out of the black: flood the black from every corner to transparent, then trim.
cutout() { # input, output
  magick "$1" -alpha set -fuzz 35% -fill none \
    -draw "color 0,0 floodfill" -draw "color %[fx:w-1],0 floodfill" \
    -draw "color 0,%[fx:h-1] floodfill" -draw "color %[fx:w-1],%[fx:h-1] floodfill" \
    -trim +repage -compose over -background none -gravity center \
    -extent "%[fx:max(w,h)]x%[fx:max(w,h)]" "$2"
}
cutout "$work/grey.png" "$work/circle.png"

# The three readers on their own, for paper: the disc's ink as alpha, minus the brushed ring
# (the figures end inside 85% of the radius, the ring starts past 90%), trimmed, centred and
# padded so they stay the size they were inside the disc. Spun about its centre by the reveal.
magick "$work/circle.png" -background white -alpha remove -colorspace gray -negate \
  \( +clone -fill black -colorize 100 -fill white -draw "circle %[fx:w/2],%[fx:h/2] %[fx:w/2],%[fx:h*0.05]" \) \
  -compose multiply -composite "$work/ink.png"
magick "$work/ink.png" -fill black -colorize 100 "$work/ink.png" -alpha off -compose copy_opacity -composite \
  -trim +repage -compose over -background none -gravity center \
  -extent "%[fx:round(max(w,h)*1.12)]x%[fx:round(max(w,h)*1.12)]" "$work/figures.png"

# The readers in white, for dark mode.
magick "$work/figures.png" -fill white -colorize 100 "$work/figures-white.png"

# A home-screen icon, `size` px square: the readers (`figures` file) on `fill`, edge to edge.
icon() { # figures, fill, size, output
  local inner=$(( $3 * icon_share / 100 ))
  magick "$1" -resize "${inner}x${inner}" -background "$2" -gravity center -extent "${3}x${3}" \
    -alpha remove -alpha off "PNG24:$4"
}

# iOS home-screen icon: the black readers on paper, 1024 px, with no alpha (App Store rule). The
# same in dark mode, as it carries its own paper; tinted is the readers in white on black, which
# iOS colours.
icon "$work/figures.png" "$paper" 1024 "$ios/AppIcon.appiconset/icon-1024.png"
cp "$ios/AppIcon.appiconset/icon-1024.png" "$ios/AppIcon.appiconset/icon-1024-dark.png"
icon "$work/figures-white.png" black 1024 "$ios/AppIcon.appiconset/icon-1024-tinted.png"

# iOS launch screen and the in-app logo: the readers alone, 160 pt.
for scale in 1 2 3; do
  px=$((160 * scale))
  magick "$work/figures.png" -resize "${px}x${px}" "PNG32:$ios/LaunchIcon.imageset/launch-icon@${scale}x.png"
done
mkdir -p "$app"
magick "$work/figures.png" -resize 160x160 "PNG32:$app/logo.png"
magick "$work/figures.png" -resize 320x320 "PNG32:$app/logo@2x.png"
magick "$work/figures.png" -resize 480x480 "PNG32:$app/logo@3x.png"

# Android, per density: legacy icons (48 dp, square and round) for light and night, both the
# readers on paper; the adaptive foreground (the readers alone, sized as on iOS within the 72 dp
# that shows of a 108 dp canvas, on @color/ic_launcher_background, paper); a monochrome layer of
# the readers for themed icons; and the launch logo (the readers alone, 160 dp).
for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  name="${pair%%:*}"
  factor="${pair##*:}"
  px() { awk -v d="$1" -v f="$factor" 'BEGIN { printf "%d", d * f + 0.5 }'; }
  legacy=$(px 48)
  canvas=$(px 108)
  safe=$(px 66)
  shown=$(px "$(awk -v s="$icon_share" 'BEGIN { print 72 * s / 100 }')")
  launch=$(px 160)
  mkdir -p "$res/mipmap-$name" "$res/mipmap-night-$name" "$res/drawable-$name"
  for dir in "mipmap-$name" "mipmap-night-$name"; do
    icon "$work/figures.png" "$paper" "$legacy" "$res/$dir/ic_launcher.png"
    magick "$res/$dir/ic_launcher.png" \
      \( +clone -alpha extract -fill black -colorize 100 -fill white -draw "circle %[fx:w/2],%[fx:h/2] %[fx:w/2],0" \) \
      -alpha off -compose copy_opacity -composite "PNG32:$res/$dir/ic_launcher_round.png"
    magick "$work/figures.png" -resize "${shown}x${shown}" -background none -gravity center \
      -extent "${canvas}x${canvas}" "PNG32:$res/$dir/ic_launcher_foreground.png"
  done
  magick "$work/figures.png" -resize "${safe}x${safe}" -background none -gravity center \
    -extent "${canvas}x${canvas}" "PNG32:$res/mipmap-$name/ic_launcher_monochrome.png"
  magick "$work/figures.png" -resize "${launch}x${launch}" "PNG32:$res/drawable-$name/launch_logo.png"
done

# Dark mode: the same readers in white on the dark paper, for the iOS launch screen (a dark
# appearance in LaunchIcon) and Android's night drawables. The app tints its own copy.
for scale in 1 2 3; do
  px=$((160 * scale))
  magick "$work/figures-white.png" -resize "${px}x${px}" "PNG32:$ios/LaunchIcon.imageset/launch-icon-dark@${scale}x.png"
done
for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  name="${pair%%:*}"
  factor="${pair##*:}"
  launch=$(awk -v f="$factor" 'BEGIN { printf "%d", 160 * f + 0.5 }')
  mkdir -p "$res/drawable-night-$name"
  magick "$work/figures-white.png" -resize "${launch}x${launch}" "PNG32:$res/drawable-night-$name/launch_logo.png"
done

# The README's icon: the iOS home-screen icon, cut to the iPhone's rounded square (a superellipse,
# |x|^5 + |y|^5 <= 1, drawn at twice the size and shrunk to smooth its edge) with a soft shadow,
# since GitHub drops any CSS that could round it.
readme="$root/docs/readme"
mkdir -p "$readme"
magick -size 1024x1024 xc:black -fx "pow(abs(2*i/w-1),5)+pow(abs(2*j/h-1),5) <= 1 ? 1 : 0" \
  -resize 512x512 "$work/squircle.png"
icon "$work/figures.png" "$paper" 512 "$work/readme-square.png"
magick "$work/readme-square.png" "$work/squircle.png" -alpha off -compose copy_opacity -composite \
  \( +clone -background "#3a2f1f" -shadow 28x10+0+8 \) +swap -compose over -background none \
  -layers merge +repage -gravity center -extent 600x600 "PNG32:$readme/icon.png"

echo "Icons written."
