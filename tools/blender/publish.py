#!/usr/bin/env python3
"""Copies Blender output into the website: compressed images + JSON the site reads.

  python3 tools/blender/publish.py floors     -> public/img/floors/*.webp + public/data/floor-renders.json
  python3 tools/blender/publish.py interiors  -> public/img/interiors/*.webp + public/data/interiors.json
  python3 tools/blender/publish.py views      -> public/img/views/floor-N.jpg
"""
import json, os, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'work', 'blender', 'out')
scene = json.load(open(os.path.join(ROOT, 'work', 'blender', 'scene.json')))
PLANS = ['third', 'fourth', 'typical', 'twelfth', 'seventeenth']


def floors():
    dst = os.path.join(ROOT, 'public', 'img', 'floors'); os.makedirs(dst, exist_ok=True)
    res = {'plans': {}}
    for p in PLANS:
        slot_of = {o['id']: str(o['slot']) for o in scene['plans'][p]['offices']}
        entry = {}
        for orient in ('wide', 'tall'):
            png = os.path.join(OUT, f'{p}-{orient}.png')
            if not os.path.exists(png):
                break
            im = Image.open(png)
            im.save(os.path.join(dst, f'{p}-{orient}.webp'), 'WEBP', quality=80, method=6)
            j = json.load(open(os.path.join(OUT, f'{p}-{orient}.json')))
            entry[orient] = {'w': j['width'], 'h': j['height'],
                             'slots': {slot_of[k]: v for k, v in j['offices'].items()}}
            od = os.path.join(OUT, f'{p}-{orient}.outdoor.json')
            labels = json.load(open(os.path.join(ROOT, 'public', 'data', 'outdoor.json'))).get(p, [])
            if os.path.exists(od) and labels:
                pts = json.load(open(od))
                entry[orient]['outdoor'] = [{'kind': l['kind'], 'size': l['size'], 'x': pt[0], 'y': pt[1]} for l, pt in zip(labels, pts)]
        if len(entry) == 2:
            res['plans'][p] = entry
    json.dump(res, open(os.path.join(ROOT, 'public', 'data', 'floor-renders.json'), 'w'), separators=(',', ':'))
    print('floors:', list(res['plans']))


def interiors():
    src = sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT, 'interiors')
    dst = os.path.join(ROOT, 'public', 'img', 'interiors'); os.makedirs(dst, exist_ok=True)
    shots = json.load(open(os.path.join(src, 'shots.json')))
    layouts = {}
    for oid, lst in shots.items():
        out = []
        for s in lst:
            im = Image.open(os.path.join(src, s['file']))
            name = os.path.splitext(s['file'])[0]
            im.save(os.path.join(dst, name + '.webp'), 'WEBP', quality=82, method=6)
            th = im.copy(); th.thumbnail((320, 180))
            bg = Image.new('RGBA', th.size, (168, 186, 205, 255)); bg.alpha_composite(th)
            bg.convert('RGB').save(os.path.join(dst, name + '-t.webp'), 'WEBP', quality=72)
            out.append({k: (round(v, 5) if isinstance(v, float) else v) for k, v in s.items() if k != 'file'} | {'img': name})
        layouts[oid] = out
    # every office -> the rendered layout it shares (same slot and same size as a rendered office)
    rendered = {}
    for p in PLANS:
        for o in scene['plans'][p]['offices']:
            if o['id'] in layouts:
                rendered[o['id']] = o
    offices = {}
    data = json.load(open(os.path.join(ROOT, 'public', 'data', 'offices.json')))
    plan_of_floor = {}
    for p in PLANS:
        for f in scene['plans'][p]['floors']:
            plan_of_floor[f] = p
    for off in data['offices']:
        if off['id'] in layouts:
            offices[off['id']] = off['id']; continue
        # same plan type -> the representative office with the same slot
        p = plan_of_floor.get(off['floor'])
        rep = next((o for o in scene['plans'][p]['offices'] if o['slot'] == off['slot']), None) if p else None
        if rep and rep['id'] in layouts:
            offices[off['id']] = rep['id']; continue
        # otherwise a rendered office of the same size and window side
        for rid, r in rendered.items():
            if r['slot'] == off['slot'] and abs(r['W'] - (off['geo']['y'] if r['win'] in 'we' else off['geo']['x'])) < 0.7 \
                    and abs(r['D'] - (off['geo']['x'] if r['win'] in 'we' else off['geo']['y'])) < 0.7:
                offices[off['id']] = rid; break
    json.dump({'layouts': layouts, 'offices': offices}, open(os.path.join(ROOT, 'public', 'data', 'interiors.json'), 'w'), separators=(',', ':'))
    print('interiors:', len(layouts), 'layouts,', len(offices), 'offices covered')


def views():
    dst = os.path.join(ROOT, 'public', 'img', 'views'); os.makedirs(dst, exist_ok=True)
    src = os.path.join(OUT, 'views')
    n = 0
    for f in sorted(os.listdir(src)):
        if f.endswith('.png'):
            im = Image.open(os.path.join(src, f)).convert('RGB')
            im.save(os.path.join(dst, f.replace('.png', '.jpg')), 'JPEG', quality=80, optimize=True, progressive=True)
            n += 1
    print('views:', n)


{'floors': floors, 'interiors': interiors, 'views': views}[sys.argv[1]]()
