"""Rebuild local scenery from the repo root. Python 3, numpy, Pillow, scipy, pyproj.
See public/licenses/NOTICE.txt for credits and the datasets' respective licences.
"""
import countryside
import csv
import gzip
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, binary_dilation
from pyproj import Transformer

cache = Path('.cache/germany')
out = Path('public/germany')
for folder in (cache, out):
    folder.mkdir(exist_ok=True, parents=True)


sources = json.loads(Path('tools/germany-sources.json').read_text())
raw = 'https://raw.githubusercontent.com/'


def source(name):
    file = cache / name
    if not file.exists():
        base = 'https://raw.githubusercontent.com/nvkelso/natural-earth-'
        if name in sources:
            req = Request(raw + sources[name]['path'])
        elif name == 'band':
            # Uncompressed RGB TIFF, 21600 columns, first strip at byte 22198.
            # Only rows 2000..2639 are needed for central Europe.
            url = base + 'raster/f04832c819e7a203d159dffe93cd9245332d6b33/10m_rasters/HYP_HR_SR/HYP_HR_SR.tif'
            req = Request(url, headers={'Range': 'bytes=129622198-171094197'})
        else:
            req = Request(base + 'vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_' + name + '.geojson')
        with urlopen(req) as response:
            data = response.read()
        if name in sources and hashlib.sha256(data).hexdigest() != sources[name]['sha256']:
            raise ValueError(f'Unexpected download: {name}')
        file.write_bytes(data)
    if name in sources and hashlib.sha256(file.read_bytes()).hexdigest() != sources[name]['sha256']:
        raise ValueError(f'Unexpected cached data: {name}')
    return file


# Equirectangular, centre 51.2 N, 10.5 E. Raster edges in km from top left.
def project(lon, lat):
    return 400 + (lon - 10.5) * 70, 512 + (51.2 - lat) * 111.2


def features(layer, include_holes=False):
    for f in json.loads(source(layer).read_text())['features']:
        geo = f['geometry']
        if not geo:
            continue
        coords = geo['coordinates']
        for shape in coords if geo['type'].startswith('Multi') else [coords]:
            path = shape[0] if geo['type'].endswith('Polygon') else shape
            lon, lat = path[0][:2]
            if 2 < lon < 19 and 44 < lat < 58 or layer == 'admin_0_countries':
                points = [project(*p[:2]) for p in path]
                # Reserve the all-ones vertex for interior rings in paths.bin.
                if include_holes and geo['type'].endswith('Polygon'):
                    for hole in shape[1:]:
                        points.append((65535/62.5, 65535/62.5))
                        points.extend(project(*p[:2]) for p in hole)
                yield f['properties'], points


# ETRS89 / UTM zone 32N. The published 600 m grid combines DGM200 and
# Copernicus GLO-90. Decode signed second differences in half metres.
def dem():
    packed = gzip.decompress(source('hgt.bin').read_bytes())
    lo, hi = np.frombuffer(packed, 'u1').reshape(2, 1471, 1101).astype('i4')
    code = lo + 256 * hi
    delta = (code >> 1) ^ -(code & 1)
    return (delta.cumsum(0).cumsum(1) * .5).astype('f')


transform = Transformer.from_crs(4326, 25832, always_xy=True)


def projected(cols, rows):
    lon, lat = np.meshgrid(10.5 + (cols - 400) / 70, 51.2 - (rows - 512) / 111.2)
    east, north = transform.transform(lon, lat)
    return (6108000 - north) / 600, (east - 270000) / 600


def outside_relief(rows, cols):
    # The outer international buffer beyond the DEM uses Natural Earth tints.
    rgb = np.fromfile(source('band'), 'uint8').reshape(640, 21600, 3)[:, 11040:11820].astype(float)
    red, green, blue = rgb.transpose(2, 0, 1)
    land = (red < 245) | (blue < 245)
    ratio = red / np.maximum(blue, 1)
    h = np.interp(ratio, [.79, .85, .96, 1.08, 1.20, 1.32], [5, 135, 515, 960, 1550, 2350])
    h[(red > 218) & (green < red) & (blue > 200)] = 2350
    h = gaussian_filter(h * land, .65) / np.maximum(.001, gaussian_filter(land.astype(float), .65))
    uv = [3400 - (51.2 - (rows - 512) / 111.2) * 60 - .5,
          (6.5 + (cols - 400) / 70) * 60 - .5]
    return map_coordinates(h, uv, order=1)


def heights():
    row, col = np.mgrid[:2049, :1601] * .5
    v, u = projected(col[0], row[:, 0])
    data = dem()
    # Do not blend away German peaks at the border. Crossfade only beyond
    # the edge of the source, over 6 km of surrounding countries.
    weight = np.clip(1 + np.minimum.reduce([v, u, 1470-v, 1100-u]) / 10, 0, 1)
    h = map_coordinates(data, [v, u], mode='nearest', order=1)
    outside = weight < 1
    h[outside] += (1-weight[outside]) * (outside_relief(row[outside], col[outside]) - h[outside])
    coast = Image.new('L', h.shape[::-1])
    for _, path in features('admin_0_countries'):
        ImageDraw.Draw(coast).polygon([(x*2+.5, y*2+.5) for x, y in path], 255)
    # The source sets the unallocated part of Lake Constance to sea level.
    lake = Image.new('L', h.shape[::-1])
    for props, path in features('de-seen.geojson'):
        if props['name'] == 'Bodensee':
            ImageDraw.Draw(lake).polygon([(x*2+.5, y*2+.5) for x, y in path], 255)
    surface = np.asarray(lake)>0
    h[surface | ((h<395) & binary_dilation(surface, iterations=4))] = 395
    # Anchor major summits to named GN250 spot heights at the nearest node.
    for f in json.loads(source('de-gipfel.geojson').read_text())['features']:
        value = f['properties']['hoehe']
        if not value or value < 500:
            continue
        x, y = [round(c*2) for c in project(*f['geometry']['coordinates'])]
        if h[y,x] > value * .65:
            h[y,x] = max(h[y,x],value)
    # Include the BKG island polygons even where Natural Earth's simplified
    # coastline misses narrow spits or islands.
    land = np.asarray(coast)>0
    land[:-1,:-1] |= mask[::2,::2,0]>0
    return np.where(land, np.maximum(h, 1), 0)


def airfields(h):
    # Flatten the complete triangles under each runway, then taper back
    # into the DEM. All runways of an airport share one field elevation.
    with source('airports.csv').open() as f:
        airports = {a['ident']: a for a in csv.DictReader(f) if a['iso_country']=='DE'
                    and a['scheduled_service']=='yes'}
    labels = {'EDAH':'Heringsdorf','EDDM':'München','EDDN':'Nürnberg','EDDP':'Leipzig/Halle',
              'EDDK':'Köln/Bonn','EDDG':'Münster/Osnabrück','EDFH':'Frankfurt-Hahn',
              'EDLP':'Paderborn/Lippstadt','EDSB':'Karlsruhe/Baden-Baden','EDVK':'Kassel',
              'ETMN':'Nordholz','ETNL':'Rostock-Laage'}
    fields = {}
    with source('runways.csv').open() as f:
        for r in csv.DictReader(f):
            code = r['airport_ident']
            if code not in airports or r['closed']!='0' or r['surface'] not in ('ASP','ASPH','CON','concrete','PEM'):
                continue
            if float(r['length_ft'] or 0)*.3048 < 1200 or not all(r[e+'_'+k+'_deg'] for k in ('latitude','longitude') for e in ('le','he')):
                continue
            a = airports[code]
            field = fields.setdefault(code, dict(name=labels.get(code,a['municipality']),height=round(float(a['elevation_ft'])*.3048),strips=[]))
            def end(side):
                x,y = project(float(r[side+'_longitude_deg']),float(r[side+'_latitude_deg']))
                return [round((x-400)*1000),round((y-512)*1000)]
            start, finish = end('le'), end('he')
            width = round(float(r['width_ft'])*.3048)
            field['strips'].append(dict(start=start,finish=finish,width=width,
                                       low=r['le_ident'],high=r['he_ident']))
            x,z = start
            dx,dz = finish[0]-x,finish[1]-z
            i,j = round((x+400000)/500),round((z+512000)/500)
            view = h[j-15:j+16,i-15:i+16]
            u,v = np.meshgrid(np.arange(i-15,i+16)*500-400000-x,np.arange(j-15,j+16)*500-512000-z)
            t = np.clip((u*dx+v*dz)/(dx*dx+dz*dz),0,1)
            # Level the apron (400 m) plus the diagonal of one 500 m DEM cell.
            blend = np.clip((1750-np.hypot(u-dx*t,v-dz*t))/630,0,1)
            view += blend * (field['height']-view)
    for field in fields.values():
        field['strips'].sort(key=lambda s: -np.linalg.norm(np.subtract(s['finish'],s['start'])))
    Path('src/world/airfields.json').write_text(json.dumps(fields,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    return fields


# 250 m base colour. Mix seeded field and forest patches with real map layers.
size = (3200, 4096)
rng = np.random.default_rng(16)


def noise(scale):
    a = rng.standard_normal((size[1] // scale, size[0] // scale), dtype=np.float32)
    return np.asarray(Image.fromarray(a).resize(size, Image.Resampling.BICUBIC))


def landcover():
    # Project the BKG forest, water and state masks in row batches.
    src = np.asarray(Image.open(source('mask.png')))
    mask = np.zeros((size[1],size[0],3),dtype='uint8')
    for row in range(0,size[1],128):
        v,u = projected((np.arange(size[0])+.5)/4, (row+np.arange(128)+.5)/4)
        for k in range(3):
            mask[row:row+128,:,k] = map_coordinates(src[:,:,k],
                [v*src.shape[0]/1470-.5,u*src.shape[1]/1100-.5],order=0)
    return mask


def paint(layer, draw, color, width=1, polygon=False):
    for props,path in features(layer):
        p = [(x*4,y*4) for x,y in path]
        ink = color(props) if callable(color) else color
        if polygon:
            draw.polygon(p,ink)
        else:
            draw.line(p,ink,width)


mask = landcover()
height = heights()
fields = airfields(height)
np.rint(height).astype('<u2').tofile(out / 'height.bin')
print('Height range:', height.min(),height.max(), 'airports:',len(fields),
      'runways:',sum(len(a['strips']) for a in fields.values()),flush=True)

inside = mask[:,:,0]>0
z = np.asarray(Image.fromarray(height.astype('f')).resize(size))
tone = noise(3) * .5 + noise(9) + noise(24) * .6
tone += np.minimum(2, z / 600)
colors = np.array([[162,155,91],[136,146,77],[111,137,65],[61,102,61],[46,85,60]],'u1')
pixels = colors[np.digitize(tone, [-1.4,-.35,.6,1.25])]
pixels[inside] = [159,156,92]
pixels[mask[:,:,1]>0] = [54,92,58]
pixels[z>1600] = [130,130,114]
pixels[z>2200] = [213,214,203]
image = Image.fromarray(pixels)
draw = ImageDraw.Draw(image)
paint('urban_areas',draw,(150,138,122),polygon=True)
for layer,ink in [('roads','#b5aa90'),('rivers_europe','#326981'),('rivers_lake_centerlines','#306780')]:
    paint(layer,draw,ink)
for layer in ['lakes','lakes_europe']:
    paint(layer,draw,'#286783',polygon=True)
# Replace Natural Earth's coarse layers inside Germany with BKG derivatives.
local = Image.fromarray(pixels)
palette = dict(stadtkern='#917e74',siedlung='#a59482',industrie='#a4a19a',verkehr='#898888',
               abbau='#ae997f',gruenanlage='#69824f',wein='#90864a',obst='#8b9952',
               gruenland='#7c964c',laubwald='#40693d',mischwald='#365f3b',nadelwald='#305549',
               heide='#928455',gebuesch='#637643',kueste='#cabb90',fels='#918c83',
               sumpf='#577455',moor='#716944',watt='#779994')
paint('de-bodennutzung-fein.geojson',ImageDraw.Draw(local),lambda p:palette[p['art']],polygon=True)
image.paste(local, mask=Image.fromarray(inside.astype('u1')*255))
# Add subtle seeded variation to fields and woods. Keep linear features sharp.
variation = noise(2)*6 + noise(5)*5 + noise(14)*4
image = Image.fromarray(np.uint8(np.clip(np.asarray(image)+variation[:,:,None],0,255)))
draw = ImageDraw.Draw(image)
for layer,ink in [('bahn','#888578'),('landesstrassen','#ada588'),('bundesstrassen','#c5b898'),
                  ('autobahnen','#ded2b1'),('fluesse-klein','#477785'),('fluesse','#296685')]:
    paint('de-'+layer+'.geojson',draw,ink)
paint('de-seen.geojson',draw,'#286783',polygon=True)
image.paste((37,97,128),(0,0,*size),Image.fromarray(mask[:,:,2]))
sea = Image.new('L',size)
paint('admin_0_countries',ImageDraw.Draw(sea),255,polygon=True)
outside = (np.asarray(sea)==0) & ~inside
image.paste((26,82,113),(0,0,*size),Image.fromarray(outside))
# At 250 m per cell, reserve exact land classes before lossy WebP compression.
# Suppress all instancing at airports, roads and waterways.
types = Image.new('L',size)
paint('de-bodennutzung-fein.geojson',ImageDraw.Draw(types),
      lambda p: 2 if p['art'] in ['siedlung','stadtkern','industrie'] else 0,polygon=True)
classes = np.asarray(types).copy()
classes[mask[:,:,1]>0] = 1
classes[~inside | (mask[:,:,2]>0)] = 0
types = Image.fromarray(classes)
obstacles = ImageDraw.Draw(types)
for layer in ['autobahnen','bundesstrassen','fluesse','fluesse-klein']:
    paint('de-'+layer+'.geojson',obstacles,0)
paint('de-seen.geojson',obstacles,0,polygon=True)
for field in fields.values():
    for strip in field['strips']:
        ends = [(1600+x/250,2048+y/250) for x,y in [strip['start'],strip['finish']]]
        draw.line(ends,'#757575')
        obstacles.line(ends,0,width=5)
        for x,y in ends:
            obstacles.ellipse((x-2,y-2,x+2,y+2),0)
# Pack four two-bit codes into each byte (west first, least significant bits).
codes = np.asarray(types).copy()
# Outside the national land-use layer, keep the international base map.
codes[~inside] = 3
packed = sum(codes[:,i::4] << (2*i) for i in range(4))
packed.tofile(out/'cover.bin')
image.save(out / 'land.webp',quality=91)

# Overview with shaded relief, country outline and darker surroundings.
dz, dx = np.gradient(height[::2,::2])
shade = np.clip(.92 + (dx + dz) / 650, .55, 1.26)
chart = image.resize((800, 1024))
germany = Image.new('L', chart.size, 96)
for props, path in features('admin_0_countries'):
    if props['ADM0_A3'] == 'DEU':
        ImageDraw.Draw(germany).polygon(path, 255)
data = np.array(chart) * shade[:-1, :-1, None] * (np.asarray(germany)[:, :, None] / 255)
chart = Image.fromarray(np.uint8(data.clip(0, 255)))
for props, path in features('admin_0_countries'):
    if props['ADM0_A3'] == 'DEU':
        ImageDraw.Draw(chart).line(path, '#ffdd9c', 2)
chart.save(out / 'overview.webp', quality=88)
cities = {}
for f in json.loads(source('populated_places_simple').read_text())['features']:
    props = f['properties']
    if props['adm0_a3'] != 'DEU':
        continue
    name = props['name']
    name = {'Cologne': 'Köln', 'Hanover': 'Hannover', 'Munich': 'München'}.get(name, name)
    x, y = project(*f['geometry']['coordinates'][:2])
    cities[name] = [round(x*1000)-400000, round(y*1000)-512000]
Path('src/world/cities.json').write_text(json.dumps(cities, ensure_ascii=False, sort_keys=True, indent=2)+'\n')

countryside.write_paths(out, features)
countryside.farmland(out)
countryside.nature(out)

# WRI records refer to farms, not individual turbines. Combine entries at
# identical coordinates and preserve capacity in MW for the visual layout.
wind = {}
for row in csv.DictReader(source('power.csv').open(encoding='utf-8')):
    if row['country'] == 'DEU' and row['primary_fuel'] == 'Wind':
        u, v = project(float(row['longitude']), float(row['latitude']))
        key = round(u * 1000) - 400000, round(v * 1000) - 512000
        wind[key] = wind.get(key, 0) + float(row['capacity_mw'])
farms = [[x, z, round(mw)] for (x, z), mw in sorted(wind.items())]
Path('src/world/windFarms.json').write_text(json.dumps(farms) + '\n')
countryside.waterways(out, features)

# PyPSA-Eur / GridKit. Keep the generalised overhead routes separate from
# the land-use dataset. Each point is [east, south] in projected metres.
grid = []
with source('grid.csv').open(encoding='utf-8') as stream:
    for row in csv.DictReader(stream, quotechar="'"):
        if ('"country"=>"DE"' not in row['tags'] or row['voltage'] not in ('220', '380')
                or row['underground'] != 'False' or row['under_construction'] != 'False'):
            continue
        path = []
        for vertex in row['geometry'].removeprefix('LINESTRING(').removesuffix(')').split(','):
            u, v = project(*map(float, vertex.split()))
            path.append([round(u * 1000) - 400000, round(v * 1000) - 512000])
        grid.append(path)
(out / 'grid.json').write_text(json.dumps(grid, separators=(',', ':')) + '\n')
