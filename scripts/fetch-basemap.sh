#!/usr/bin/env bash
# Cuts the self-hosted basemap of the data page out of a Protomaps daily build (SPEC-0008 §7.1):
# the whole island of Ireland and the sea around it, up to zoom 13 (about 140 MB).
#
#   scripts/fetch-basemap.sh [YYYYMMDD] [output directory]
#
# Needs the pmtiles CLI (https://github.com/protomaps/go-pmtiles, `brew install pmtiles`).
# Defaults: yesterday's build, written to apps/web/public/basemap/ (git-ignored; served by
# `next dev`). For production, upload the file to the scci-media R2 bucket (SPEC-0008 §11).
set -euo pipefail

date="${1:-$(date -v-1d +%Y%m%d 2>/dev/null || date -d yesterday +%Y%m%d)}"
out="${2:-$(dirname "$0")/../apps/web/public/basemap}"
mkdir -p "$out"
file="$out/ireland-z13-$date.pmtiles"

pmtiles extract "https://build.protomaps.com/$date.pmtiles" "$file" \
  --bbox=-11.0,51.2,-5.0,55.6 --maxzoom=13
pmtiles verify "$file"
ls -lh "$file"
