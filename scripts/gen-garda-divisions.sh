#!/usr/bin/env bash
# Generates the outlines of the 21 Garda divisions of the new operating model (SPEC-0009 §7):
#
#   apps/web/public/geo/garda-divisions.json
#
# Run by hand when the data changes:  scripts/gen-garda-divisions.sh
# Needs GDAL (ogr2ogr with SpatiaLite), e.g. `brew install gdal`.
#
# CSO publishes only the 28 divisions of 2013 (census 2011 boundary files, CC BY 4.0). The new
# divisions are unions of the old ones, except Kilkenny/Carlow, which is split along the county
# line: Carlow joins Kildare, Kilkenny joins Waterford. A few stations moved since, so the result
# is approximate, as the page says.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/apps/web/public/geo/garda-divisions.json"
counties="$root/apps/web/public/geo/counties-2019.json"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

curl -fsSL -o "$work/divisions.zip" \
  https://www.cso.ie/en/media/csoie/census/census2011boundaryfiles/Garda_Divisions.zip
unzip -q "$work/divisions.zip" -d "$work/src"
shp="$(find "$work/src" -name '*.shp' | head -n 1)"

# Old divisions and the counties in one GeoPackage, both in WGS 84.
db="$work/work.gpkg"
ogr2ogr -f GPKG "$db" "$shp" -nln old -t_srs EPSG:4326 -lco GEOMETRY_NAME=geom -nlt PROMOTE_TO_MULTI
ogr2ogr -f GPKG -update "$db" "$counties" -nln counties -lco GEOMETRY_NAME=geom -nlt PROMOTE_TO_MULTI

key_of="CASE DIVISION
  WHEN 'Louth' THEN 'louth-cavan-monaghan' WHEN 'Cavan/Monaghan' THEN 'louth-cavan-monaghan'
  WHEN 'Mayo' THEN 'mayo-roscommon-longford' WHEN 'Roscommon/Longford' THEN 'mayo-roscommon-longford'
  WHEN 'Cork North' THEN 'cork-county' WHEN 'Cork West' THEN 'cork-county'
  WHEN 'Cork City' THEN 'cork-city'
  WHEN 'Clare' THEN 'clare-tipperary' WHEN 'Tipperary' THEN 'clare-tipperary'
  WHEN 'Meath' THEN 'meath-westmeath' WHEN 'Westmeath' THEN 'meath-westmeath'
  WHEN 'Wexford' THEN 'wexford-wicklow' WHEN 'Wicklow' THEN 'wexford-wicklow'
  WHEN 'Kildare' THEN 'kildare-carlow'
  WHEN 'Waterford' THEN 'waterford-kilkenny'
  WHEN 'Laois/Offaly' THEN 'laois-offaly'
  WHEN 'Sligo/Leitrim' THEN 'sligo-leitrim'
  WHEN 'Donegal' THEN 'donegal' WHEN 'Galway' THEN 'galway' WHEN 'Kerry' THEN 'kerry'
  WHEN 'Limerick' THEN 'limerick'
  WHEN 'DMR North' THEN 'dmr-north' WHEN 'DMR North Central' THEN 'dmr-north-central'
  WHEN 'DMR South' THEN 'dmr-south' WHEN 'DMR South Central' THEN 'dmr-south-central'
  WHEN 'DMR East' THEN 'dmr-east' WHEN 'DMR West' THEN 'dmr-west'
END"

# Kilkenny/Carlow: the part inside County Carlow, and the rest (no gaps where the generalised
# county outline and the division outline disagree).
# Union, then simplify without breaking shared borders (about 50 m, as for the county outlines),
# then repair what simplification leaves behind.
sql="SELECT key, ST_Multi(CollectionExtract(ST_MakeValid(
    ST_SimplifyPreserveTopology(ST_Union(geom), 0.0005)), 3)) AS geom FROM (
  SELECT $key_of AS key, geom FROM old WHERE DIVISION <> 'Kilkenny/Carlow'
  UNION ALL
  SELECT 'kildare-carlow', ST_Intersection(o.geom, c.geom)
    FROM old o, counties c WHERE o.DIVISION = 'Kilkenny/Carlow' AND c.key = 'carlow'
  UNION ALL
  SELECT 'waterford-kilkenny', ST_Difference(o.geom, c.geom)
    FROM old o, counties c WHERE o.DIVISION = 'Kilkenny/Carlow' AND c.key = 'carlow'
) GROUP BY key ORDER BY key"

rm -f "$out"
# 6 decimals: with fewer, rounding leaves small self-intersections.
ogr2ogr -f GeoJSON "$out" "$db" -dialect sqlite -sql "$sql" -nln garda-divisions \
  -lco COORDINATE_PRECISION=6 -lco RFC7946=YES -lco WRITE_NAME=NO

# Drop the slivers the Carlow split leaves behind: rings with fewer than four distinct points.
node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs";
const path = process.argv[1];
const g = JSON.parse(readFileSync(path, "utf8"));
const ok = (ring) => new Set(ring.map((p) => p.join(","))).size >= 3 && ring.length >= 4;
for (const f of g.features) {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const kept = polys.filter((p) => ok(p[0])).map((p) => [p[0], ...p.slice(1).filter(ok)]);
  f.geometry = { type: "MultiPolygon", coordinates: kept };
}
g.features.sort((a, b) => a.properties.key.localeCompare(b.properties.key));
writeFileSync(path, JSON.stringify({ type: "FeatureCollection", features: g.features }));
' "$out"

count="$(grep -o '"key":' "$out" | wc -l | tr -d ' ')"
if [ "$count" != 21 ]; then
  echo "expected 21 divisions, got $count" >&2
  exit 1
fi
if grep -q '"key": *null' "$out"; then
  echo "a division has no key (unknown name in the CSO file?)" >&2
  exit 1
fi
echo "$out: $count divisions, $(wc -c < "$out" | tr -d ' ') bytes"
