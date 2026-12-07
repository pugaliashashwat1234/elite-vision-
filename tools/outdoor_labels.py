#!/usr/bin/env python3
"""Terrace and balcony labels, read off the brochure plans (pages 12-15).

Each label is placed where the brochure prints it. Positions are brochure pixels on the
3600 px plan images, converted to plan feet with the same frame as trace_plans.py.
Writes public/data/outdoor.json: {plan: [{kind, size, x, y}]}.
"""
import json, os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PX_PER_FT, H, OX, OY = 12.85, 2379, 432.775, 503.4   # frame from trace_plans.py (typical slab)


def ft(x, y):
    return round((H - y - OX) / PX_PER_FT, 2), round((x - OY) / PX_PER_FT, 2)


# (kind, size as printed in the brochure, brochure x, brochure y)
LABELS = {
    'third': [  # img-013
        ('Terrace', '21′9″ × 10′4½″', 500, 1170),
        ('Terrace', '32′6″ × 10′4½″', 524, 1490),
        ('Terrace', '24′9″ × 12′4½″', 618, 1780),
        ('Terrace', '13′9″ × 12′4½″', 882, 1780),
        ('Terrace', '14′4½″ × 12′4½″', 1070, 1780),
        ('Terrace', '14′10½″ × 7′0″', 1262, 1830),
        ('Terrace', '13′9″ × 7′0″', 1456, 1830),
        ('Terrace', '14′1½″ × 7′0″', 1634, 1830),
        ('Terrace', '13′1½″ × 7′0″', 1818, 1830),
        ('Balcony', '15′4½″ × 7′0″', 2000, 1830),
        ('Balcony', '15′0″ × 7′0″', 2200, 1830),
    ],
    'fourth': [  # img-014
        ('Terrace', '28′10½″ × 10′0″', 2960, 850),
        ('Terrace', '11′3″ × 10′0″', 2960, 1080),
        ('Terrace', '13′6″ × 10′0″', 2960, 1250),
        ('Terrace', '3′0″ wide', 2980, 1510),
        ('Terrace', '18′4½″ × 13′0″', 2868, 1780),
        ('Terrace', '35′0″ × 7′0″', 2570, 1826),
    ],
    'twelfth': [  # img-016
        ('Balcony', '30′4½″ × 7′0″', 2072, 1810),
    ],
    'seventeenth': [  # img-017
        ('Terrace', '28′0″ × 16′6″', 790, 1082),
        ('Terrace', '29′0″ × 31′10½″', 1724, 1552),
        ('Terrace', '29′3″ × 29′3″', 2110, 1544),
        ('Terrace', '11′0″ × 47′6″', 2828, 1030),
        ('Covered balcony', '5′6″ wide', 2574, 690),
        ('Covered balcony', '4′0″ wide', 2848, 1666),
        ('Covered balcony + open terrace', '5′0″ + 5′0″ wide', 2100, 1790),
    ],
}

out = {}
for plan, rows in LABELS.items():
    out[plan] = []
    for kind, size, x, y in rows:
        fx, fy = ft(x, y)
        out[plan].append({'kind': kind, 'size': size, 'x': fx, 'y': fy})
json.dump(out, open(os.path.join(ROOT, 'public', 'data', 'outdoor.json'), 'w'), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in out.items()})
