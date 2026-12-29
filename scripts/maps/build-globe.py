# Sample Natural Earth at even angular spacing for the rotating login globe.
import json, math
from pathlib import Path

features = json.loads(Path(".next/natural-earth-countries.geojson").read_text())["features"]
rows = {}
for feature in features:
    geom = feature["geometry"]
    polygons = geom["coordinates"]
    if geom["type"] == "Polygon":
        polygons = [polygons]
    for polygon in polygons:
        edges = [(a,b) for ring in polygon for a,b in zip(ring,ring[1:])]
        south, north = min(p[1] for p in polygon[0]), max(p[1] for p in polygon[0])
        for lat in range(math.ceil(south), math.ceil(north)):
            cuts = sorted(x+(lat-y)*(u-x)/(v-y) for (x,y),(u,v) in edges if (y>lat)!=(v>lat))
            spacing = 360/max(1,round(360*math.cos(math.radians(lat))))
            for left,right in zip(cuts[::2],cuts[1::2]):
                row = rows.setdefault(lat,set())
                row.update(round(i*spacing,2) for i in range(math.ceil(left/spacing),math.ceil(right/spacing)))
dots = [[lat,*sorted(rows[lat])] for lat in sorted(rows) if rows[lat]]
Path("lib/auth/world-dots.json").write_text(json.dumps(dots,separators=(",",":"))+"\n")
print(sum(len(row)-1 for row in dots))
