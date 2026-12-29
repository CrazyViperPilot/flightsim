"""Refine selected parts of the existing DEM, projected metres east/south."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter


def write(out, height, features):
    config = json.loads(Path('src/world/highlands.json').read_text())
    step = config['step']
    base = np.rint(height).astype('<u2')
    levels = {'Königssee': 603, 'Obersee': 613, 'Eibsee': 973, 'Tegernsee': 726,
              'Kochelsee': 599, 'Walchensee': 801, 'Sylvensteinsee': 767,
              'Forggensee': 781, 'Schliersee': 777}
    levels.update({k: v['level'] for k, v in config['dams'].items()})
    lakes = [(levels[p['name']], path) for p, path in features('de-seen.geojson')
             if p['name'] in levels]
    rng = np.random.default_rng(2962)
    with (out / 'height.bin').open('wb') as stream:
        base.tofile(stream)
        for west, north, east, south in config['bounds']:
            z, x = np.mgrid[north:south+step:step, west:east+step:step]
            # Start on exactly the same SW-NE triangles as the simulator.
            i, j = x//500 + 800, z//500 + 1024
            a, b = x%500/500., z%500/500.
            raw = (base[j,i]*np.maximum(0,1-a-b) + base[j+1,i+1]*np.maximum(0,a+b-1)
                   + base[j,i+1]*np.minimum(a,1-b) + base[j+1,i]*np.minimum(b,1-a))
            # Sharpen rocky ridges, protecting valley floors and survey anchors.
            slope = np.hypot(*np.gradient(raw, step))
            rough = np.clip((raw-1080)/850,0,1)*np.clip(slope*2,0,1)
            noise = rng.normal(size=raw.shape)
            ridge = gaussian_filter(noise,1.3)*3.2 + noise*.29
            gain = np.sin(np.pi*a)**2 + np.sin(np.pi*b)**2
            fine = raw + rough*gain*(15-38*np.abs(ridge))
            for level, path in lakes:
                points = [((u*1000-400000-west)/step,(v*1000-512000-north)/step) for u,v in path]
                if not any(0<=u<x.shape[1] and 0<=v<x.shape[0] for u,v in points):
                    continue
                # Use a local window so EDT never spans the whole alpine strip.
                u,v = np.array(points).T
                lo = np.maximum(0,np.floor([v.min(),u.min()]).astype(int)-9)
                hi = np.ceil([v.max(),u.max()]).astype(int)+10
                tile = fine[lo[0]:hi[0],lo[1]:hi[1]]
                mask = Image.new('L',tile.shape[::-1])
                ImageDraw.Draw(mask).polygon([(round(p-lo[1]),round(q-lo[0])) for p,q in points],1)
                distance = distance_transform_edt(np.asarray(mask)==0)
                tile += (level-tile)*np.clip((5-distance)/3,0,1)**2
            # At the outlets, lower the downstream bed and blend the banks
            # into the existing valley. The crest itself follows a grid line.
            for d in config['dams'].values():
                if not west < d['x'] < east:
                    continue
                angle = np.deg2rad(d['angle'])
                dx,dz = x-d['x'],z-d['z']
                u = np.abs(dx*np.cos(angle)-dz*np.sin(angle))
                v = dx*np.sin(angle)+dz*np.cos(angle)
                t = np.clip((d['span']/2+160-u)/180,0,1)*np.clip((580-np.abs(v))/310,0,1)
                bed = d['level']-d['drop']*np.clip(v/step,0,1)
                fine += (bed-fine)*t
            border = np.minimum.reduce([x-west,east-x,z-north,south-z])
            fine = raw + np.clip(border/1000,0,1)*(fine-raw)
            np.rint(fine).astype('<u2').tofile(stream)
