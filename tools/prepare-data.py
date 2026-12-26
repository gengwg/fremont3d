# Raw downloads -> the small files kept in data/. Run: uv run --no-project --with pillow python tools/prepare-data.py <dir with osm.json and ov.jsonl>
#   osm.json   Overpass result of data/osm.overpassql (OpenStreetMap, ODbL)
#   ov.jsonl   uvx overturemaps download --bbox=-122.07,37.47,-121.87,37.60 -f geojsonseq --type=building (OSM, Microsoft ODbL; USGS lidar)
import concurrent.futures, gzip, io, json, math, pathlib, sys, urllib.request
from PIL import Image
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).parent.parent / 'data'
KEEP = {'highway','name','oneway','bridge','tunnel','railway','service','waterway','natural','landuse','leisure','amenity','tourism','historic','place','man_made','lanes','area','layer','type','access'}
els = []
for e in json.load(open(src / 'osm.json'))['elements']:
    t = e.get('tags', {})
    if 'building' in t: continue
    if e['type'] == 'way' and (t.get('footway') in ('sidewalk', 'crossing', 'traffic_island') or t.get('service') in ('driveway', 'parking_aisle', 'drive-through', 'emergency_access') or t.get('highway') == 'steps' or t.get('railway') in ('disused', 'abandoned', 'razed', 'platform', 'proposed')): continue
    if e['type'] == 'node' and not (t.get('highway') == 'traffic_signals' or 'place' in t): continue
    r = lambda p: {'lat': round(p['lat'], 6), 'lon': round(p['lon'], 6)}
    o = {'type': e['type'], 'id': e['id'], 'tags': {k: v for k, v in t.items() if k in KEEP}}
    if e['type'] == 'node': o.update(r(e))
    if 'geometry' in e: o['geometry'] = [r(p) for p in e['geometry']]; o['nodes'] = e['nodes']
    if 'members' in e: o['members'] = [{'role': m['role'], 'geometry': [r(p) for p in m['geometry']]} for m in e['members'] if m.get('geometry')]
    els.append(o)
with gzip.GzipFile(out / 'osm.json.gz', 'wb', mtime=0) as f: f.write(json.dumps({'elements': els}, separators=(',', ':'), ensure_ascii=False).encode())
rows = []
for l in open(src / 'ov.jsonl'):
    l = l.strip().lstrip('\x1e')
    if not l: continue
    f = json.loads(l); p = f['properties']; g = f['geometry']
    if p.get('is_underground'): continue
    for ring in ([g['coordinates'][0]] if g['type'] == 'Polygon' else [c[0] for c in g['coordinates']]):
        rows.append('\t'.join([f"{p['height']:.1f}" if p.get('height') else '', str(p.get('num_floors') or ''), p.get('class') or '', p.get('subtype') or '', ((p.get('names') or {}).get('primary') or '').replace('\t', ' '), ' '.join(f'{x:.6f},{y:.6f}' for x, y in ring[:-1])]))
rows.sort(key=lambda r: r.rsplit('\t', 1)[1])
with gzip.GzipFile(out / 'buildings.tsv.gz', 'wb', mtime=0) as f: f.write('\n'.join(rows).encode())
# terrain: one height every 100 m over a box wider than the city, in whole metres. Terrarium tiles from AWS Terrain Tiles, zoom 13
Z = 13; X = lambda lo: (lo + 180) / 360 * 2 ** Z; Y = lambda la: (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * 2 ** Z
x0, x1, y0, y1 = int(X(-122.13)), int(X(-121.83)), int(Y(37.615)), int(Y(37.455)); im = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
def tile(t): return t, Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png', timeout=30).read())).convert('RGB')
with concurrent.futures.ThreadPoolExecutor(8) as ex:
    for (x, y), q in ex.map(tile, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]): im.paste(q, ((x - x0) * 256, (y - y0) * 256))
px = im.load(); LAT0, LON0 = 37.5485, -121.972; KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110996; bx, bz, step, nx, nz = -13000, -6700, 100, 251, 161; h = []
for j in range(nz):
    for i in range(nx):
        lo, la = LON0 + (bx + i * step) / KX, LAT0 - (bz + j * step) / KZ; a = min(im.width - 1, max(0, int((X(lo) - x0) * 256))); b = min(im.height - 1, max(0, int((Y(la) - y0) * 256))); r, g, c = px[a, b]; h.append(round(r * 256 + g + c / 256 - 32768))
json.dump({'x': bx, 'z': bz, 'step': step, 'nx': nx, 'nz': nz, 'h': h}, open(out / 'terrain.json', 'w'), separators=(',', ':'))
print('osm', len(els), 'buildings', len(rows), 'highest', max(h), 'at', bx + h.index(max(h)) % nx * step, bz + h.index(max(h)) // nx * step)
