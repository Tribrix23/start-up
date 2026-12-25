import json,urllib.request,math
from pathlib import Path
cache=Path('.next/natural-earth-countries.geojson')
if not cache.exists():
 cache.write_bytes(urllib.request.urlopen('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',timeout=30).read())
data=json.loads(cache.read_text())
def project(p):return [(p[0]-116)/31*720,(47-p[1])/44*1120]
def inside(x,y,ring):
 result=False;j=len(ring)-1
 for i,(xi,yi) in enumerate(ring):
  xj,yj=ring[j]
  if (yi>y)!=(yj>y) and x<(xj-xi)*(y-yi)/(yj-yi)+xi:result=not result
  j=i
 return result
out={}
for country in ['Philippines','Japan']:
 f=next(f for f in data['features'] if f['properties']['ADMIN']==country)
 polys=f['geometry']['coordinates'];polys=polys if f['geometry']['type']=='MultiPolygon' else [polys]
 points=set()
 for poly in polys:
  rings=[[project(p) for p in ring] for ring in poly]
  xs=[p[0] for p in rings[0]];ys=[p[1] for p in rings[0]]
  for y in range(max(0,math.floor(min(ys)/4)*4),min(1120,math.ceil(max(ys)))+1,4):
   for x in range(max(0,math.floor(min(xs)/4)*4),min(720,math.ceil(max(xs)))+1,4):
    if inside(x,y,rings[0]) and not any(inside(x,y,hole) for hole in rings[1:]):points.add((x,y))
 out[country.lower()]=sorted(points,key=lambda p:(p[1],p[0]))
Path('lib/auth/japan-philippines-points.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
print({k:len(v) for k,v in out.items()})

# Emit the browser-cacheable static asset and update its content-addressed manifest.
import hashlib
parts=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 1190"><g transform="translate(50 35)">']
for country,points in out.items():
 path=''.join(f'M{x-1.4:g} {y:g}a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0' for x,y in points)
 parts.append(f'<path d="{path}" fill="rgb(120,116,144)" opacity="{.4 if country=="japan" else .29}"/>')
nodes=[project(p) for p in [(120.9842,14.5995),(123.8854,10.3157),(125.6131,7.0731),(139.6917,35.6895)]]
for i,(x,y) in enumerate(nodes):parts.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{4 if i==3 else 2.3}" fill="#8b65cc"/>')
x,y=nodes[3]
parts.append(f'<text x="{x+20:.3f}" y="{y-4:.3f}" fill="#514064" font-family="sans-serif" font-size="16">Tokyo</text><text x="{x+20:.3f}" y="{y+14:.3f}" fill="#9690ac" font-family="monospace" font-size="11">ap-northeast-1</text></g></svg>')
svg=''.join(parts);digest=hashlib.sha256(svg.encode()).hexdigest()[:12];asset=f'/maps/auth-network.{digest}.svg'
Path('public/maps').mkdir(exist_ok=True);Path('public'+asset).write_text(svg)
Path('lib/auth/network-map-asset.json').write_text(json.dumps({'url':asset})+'\n')
print('Static map asset:',asset)

# Precompute only the small land-dot neighborhoods illuminated on packet arrival.
points=[(x+50,y+35) for values in out.values() for x,y in values]
arrival=[]
for lon,lat in [(139.6917,35.6895),(139.6917,35.6895),(123.8854,10.3157),(125.6131,7.0731)]:
 x,y=project((lon,lat));cx,cy=x+50,y+35;bands=[]
 for band in range(3):
  near=[(x,y) for x,y in points if band*9<=math.hypot(x-cx,y-cy)<(band+1)*9]
  bands.append(''.join(f'M{x-1.5:g} {y:g}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0' for x,y in near))
 arrival.append(bands)
Path('lib/auth/network-arrival-glow.json').write_text(json.dumps(arrival,separators=(',',':'))+'\n')

# Compact arrival neighborhoods for both ends of the bidirectional routes.
impact={}
for name,lon,lat in [('tokyo',139.6917,35.6895),('manila',120.9842,14.5995),('cebu',123.8854,10.3157),('davao',125.6131,7.0731)]:
 x,y=project((lon,lat));cx,cy=x+50,y+35
 impact[name]=[''.join(f'M{x-1.4:g} {y:g}a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0' for x,y in points if band*6<=math.hypot(x-cx,y-cy)<(band+1)*6) for band in range(2)]
Path('lib/auth/network-impact-dots.json').write_text(json.dumps(impact,separators=(',',':'))+'\n')
