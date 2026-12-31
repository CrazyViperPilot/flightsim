"""Germany scenery detail. Called by germany.py, with the same projected paths."""
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter, minimum_filter
from scipy.spatial import cKDTree


def write_paths(out, features):
    # <kind, vertex count, (east, south)...>, unsigned LE words. Units are
    # 16 metres from the NW corner of the national map. Order is paint order.
    land = {'gruenland': 1, 'gruenanlage': 1, 'heide': 1, 'wein': 1, 'obst': 1,
            'laubwald': 2, 'mischwald': 2, 'gebuesch': 2, 'nadelwald': 3,
            'siedlung': 4, 'stadtkern': 4, 'industrie': 19, 'verkehr': 14,
            'watt': 17, 'kueste': 18}
    layers = [
        ('bodennutzung-fein', lambda p: land.get(p['art'])),
        ('bahn', lambda p: 15), ('landesstrassen', lambda p: 5),
        ('bundesstrassen', lambda p: 6), ('autobahnen', lambda p: 7),
        ('fluesse-klein', lambda p: 8 if p['klasse'] == 4 else 9),
        ('fluesse', lambda p: 10 if p['klasse'] == 2 else
         12 if p['name'] in ('Rhein', 'Elbe') else 11),
        ('seen', lambda p: 13), ('gewaesser', lambda p: 16 if p['art'] == 'meer' else 13),
    ]
    # Append coastal land classes so offsets used to seed rail/road traffic stay stable.
    coast = []
    with (out / 'paths.bin').open('wb') as stream:
        for name, category in layers:
            for props, path in features('de-' + name + '.geojson', include_holes=True):
                kind = category(props)
                if not kind or (kind == 18 and min(y for x, y in path) > 280):
                    continue
                if name == 'seen' and props.get('id') == 'DEBKGDL100007R7J':
                    # The pinned BKG polygon closes across the Obersee. Replace
                    # just that seam with Natural Earth's Swiss/Austrian shore,
                    # ordered from Konstanz towards Bregenz. Keep the German bank.
                    shore = next(line for info, line in features('lakes')
                                 if info.get('name') == 'Bodensee')
                    if len(path) != 79 or len(shore) != 65:
                        raise ValueError('Check Lake Constance shoreline endpoints')
                    path = path[:5] + shore[27:1:-1] + path[10:]
                points = np.rint(np.asarray(path) * 62.5).clip(0, 65535).astype('<u2')
                record = struct.pack('<HH', kind, len(points)) + points.tobytes()
                if kind in (17, 18):
                    coast.append(record)
                else:
                    stream.write(record)
        stream.writelines(coast)


def texture(size, rng):
    """Tileable value noise. Each texel wraps across the periodic boundary."""
    y, x = np.indices((size, size), dtype='f')

    def noise(period, stretch=1):
        values = rng.standard_normal((round(size / period), round(size / period / stretch)), dtype='f')
        return map_coordinates(values, [y * (values.shape[0] / size),
                                        x * (values.shape[1] / size)], mode='grid-wrap', order=1)
    return y, x, noise


def farmland(out):
    # 5.12 km tile. Jittered districts have their own row direction. Cut each
    # into narrow parcels, then add a verge, wheel tracks and changes in crop.
    rng = np.random.default_rng(216)
    n = 2048
    y, x, noise = texture(n, rng)
    seeds = np.indices((11, 11)).reshape(2, -1).T
    centers = (seeds + rng.uniform(.06, .94, seeds.shape)) * n / 11
    tree = cKDTree(centers, boxsize=n)
    _, district = tree.query(np.dstack((x + noise(85)*5, y + noise(60)*5)))
    angle = rng.uniform(-1.35, 1.35, len(seeds)).astype('f')[district]
    dx = (x - centers[:, 0].astype('f')[district] + n/2) % n - n/2
    dy = (y - centers[:, 1].astype('f')[district] + n/2) % n - n/2
    u = dx * np.cos(angle) - dy * np.sin(angle)
    v = dx * np.sin(angle) + dy * np.cos(angle)
    width = rng.uniform(27, 86, len(seeds)).astype('f')[district]
    length = rng.uniform(88, 192, len(seeds)).astype('f')[district]
    parcel = district * 1024 + np.floor(u / width).astype(int) + 32 * np.floor(v / length).astype(int)
    palette = np.array([[115,143,62], [156,160,63], [102,133,56], [181,163,86],
                        [196,169,94], [136,154,70], [157,135,86], [123,145,54],
                        [147,164,76], [112,139,62], [181,151,82], [208,184,100],
                        [135,153,67], [92,125,58], [164,163,76], [150,132,88]], dtype='f')
    crops = rng.integers(len(palette), size=(len(seeds)+1)*1024)[parcel]
    rgb = palette[crops]
    row = u % width
    shade = (noise(28)*4 + noise(5)*3 + noise(1)*6 + 4*np.sin(row*1.6)
             + 4*np.sin(row*.6) + 5*np.sin(v*.05))
    rgb += shade[:, :, None]
    edge = maximum_filter(district, 3, mode='wrap') != minimum_filter(district, 3, mode='wrap')
    lane = edge & (noise(120) < -.45)
    rgb[edge] = [65, 92, 42]
    hedge = maximum_filter((edge & ~lane).astype('f'), 3, mode='wrap') * (noise(12) > 0)
    rgb *= (1 - .41*gaussian_filter(np.roll(hedge, (2, 1), (0, 1)), 1.5, mode='wrap'))[:, :, None]
    rgb += (noise(1)*14*hedge)[:, :, None]
    # 10 m cells, same origin as the fields texture. Store the planting
    # angle, a parcel-specific tint and a flag for hedgerow placement. The
    # game uses the same lookup for the crop shader and the 3D vegetation.
    axis = np.rint((angle[2::4, 2::4] + 1.35) * (255 / 2.7)).astype('u1')
    stage = rng.integers(128, size=(len(seeds)+1)*1024, dtype='u1')[parcel]
    tint = stage[2::4, 2::4]
    edge_cells = hedge.reshape(n//4, 4, n//4, 4).sum(axis=(1, 3)) >= 4
    np.dstack((axis, tint | (edge_cells.astype('u1') << 7))).tofile(out / 'plots.bin')
    # The last 12 m are cultivated across the main runs, leaving a pair of
    # curved wheel marks where machines turn. Use a separate random stream
    # so the planting directions, parcel ids and hedgerow mask stay fixed.
    field_rng = np.random.default_rng(413)
    _, _, surface = texture(n, field_rng)
    ends = np.minimum(v % length, length - v % length)
    sides = np.minimum(row, width - row)
    margin = np.minimum(sides, ends)
    cut = np.clip((6 - ends) / 2, 0, 1)
    headland = np.cos(ends * 2.85) * 7 - 8
    # Each full turn joins adjacent 25 m tramlines with a rounded U.
    arc = np.hypot(row % 10 - 5, np.maximum(0, 7 - ends))
    wheel = np.exp(-((np.abs(arc - 5) - .45) / .42)**2)
    boundary = np.clip(2 - margin, 0, 1)
    texture_mix = surface(9)*5 + surface(2)*3
    rgb += (cut*(headland + texture_mix) - 26*wheel + 8*boundary)[:, :, None]
    # Ground colour beneath the shader's sowing rows. Keep ripening patches
    # inside parcels and break up the grass at their margins. Stages 114-127
    # are baled stubble, shared with the CPU placement in fieldPlots.ts.
    moisture = surface(48)*.41 + surface(15)*.27 + surface(5)*.11
    golden = np.clip(.3 + moisture + np.sin(v*.04)*.11, 0, 1)
    ripe = (stage >= 88) & (stage < 114) & ~edge
    baled = (stage >= 114) & ~edge
    rgb[ripe] += golden[ripe, None]*[33, 16, -5]
    straw = np.array([188, 152, 86]) + golden[:, :, None]*[34, 34, 19]
    straw += (texture_mix + 8*np.cos(u*1.23) - cut*18 - wheel*30)[:, :, None]
    rgb[baled] = straw[baled]
    # Wheel turns and changes in soil moisture stay visible above the
    # distance where sub-metre tramlines are filtered away.
    rgb *= (1 + moisture*.095 - .14*wheel - .04*cut)[:, :, None]
    # Dry grassy banks alternate with pale worn field tracks.
    worn = surface(83)
    dirt = np.clip(.46 + worn*.68, 0, 1)
    verge = np.array([78, 105, 47]) + dirt[:, :, None] * [95, 46, 61]
    verge += (surface(2)*9 + surface(14)*7)[:, :, None]
    blend = np.clip((1.24 - margin + surface(3)*.15)*1.25, 0, 1)
    rgb += (verge-rgb)*blend[:, :, None]
    rgb[lane] = (np.array([179, 157, 107]) +
                 (surface(5)*9+surface(1)*7)[lane,None])
    Image.fromarray(rgb.clip(0, 255).astype('u1')).save(out / 'fields.webp', quality=93)


def nature(out):
    # 1.024 km tile. Independent linear channels for canopy relief, grass and
    # wavelets. PNG keeps high-frequency data independent across channels.
    rng = np.random.default_rng(317)
    n = 1024
    y, x, noise = texture(n, rng)
    # A height field of overlapping rounded crowns lit from the north-west.
    tops = np.zeros_like(y)
    for radius in (4, 6, 9):
        peaks = rng.uniform(.8, 1.2, (n, n)).astype('f')
        peaks[rng.random((n, n)) > .005] = 0
        for row in range(-radius, radius+1):
            for col in range(-radius, radius+1):
                d = (row*row + col*col) / radius**2
                if d < 1:
                    np.maximum(tops, np.roll(peaks, (row, col), (0, 1)) * (1-d)**.65, out=tops)
    shade = np.roll(tops, (4, 3), (0, 1))
    canopy = 94 + tops*92 - shade*56 + noise(30)*15 + noise(2)*13
    swath = np.sin(y*.57 + x*.21 + noise(84)*2)
    grass = 128 + swath*12 + noise(125)*29 + noise(24)*15 + noise(5)*9 + noise(1)*14
    waves = 128 + noise(3, 5)*38 + noise(1, 3)*23 + noise(12, 4)*16
    data = np.dstack((canopy, grass, waves))
    Image.fromarray(data.clip(0, 255).astype('u1')).save(out / 'nature.png')


if __name__ == '__main__':
    from pathlib import Path
    target = Path('public/germany')
    farmland(target)
    nature(target)


def waterways(out, features):
    """Approximate four long Rhine/Elbe channels from opposite BKG banks."""
    import json
    # Indices at the two ends of each closed ring in the pinned source.
    ends = {'DEBKGDL1000077XZ': (22, 395), 'DEBKGDL100003P6G': (1, 162),
            'DEBKGDL100003P6E': (39, 252), 'DEBKGDL100003P6R': (0, 117)}

    def samples(line, spacing):
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        return np.column_stack([np.interp(np.arange(0, d[-1], spacing), d, axis)
                                for axis in line.T])

    routes = []
    for props, path in features('de-gewaesser.geojson'):
        if props['id'] not in ends:
            continue
        i, j = ends[props['id']]
        ring = np.array(path) * 1000 - [400000, 512000]
        bank = samples(ring[i:j+1], 40)
        other = samples(np.vstack((ring[j:], ring[1:i+1])), 40)
        # Couple to the closest point across the channel, smooth over
        # 120 m to remove small bank irregularities and trim the end caps.
        opposite = other[cKDTree(other).query(bank)[1]]
        middle = gaussian_filter((bank + opposite) / 2, sigma=(3, 0))
        route = samples(middle[12:-12], 120)
        routes.append(np.rint(route).astype(int).tolist())
    if len(routes) != len(ends):
        raise ValueError('Missing BKG river banks')
    (out / 'waterways.json').write_text(json.dumps(routes, separators=(',', ':')) + '\n')
