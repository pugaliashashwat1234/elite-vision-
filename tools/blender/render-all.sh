#!/bin/sh
# Renders everything the website needs, in order of importance. ~3-4 hours on 4 CPU cores.
cd "$(cd "$(dirname "$0")" && pwd)/../.."
PY=${BLENDER_PY:-/home/user/blender/venv/bin/python}
O=work/blender/out
for p in typical fourth third twelfth seventeenth; do
  $PY tools/blender/render_floor.py $p $O/$p-wide.png 2400 1350 64 wide 2>&1 | grep -i "error\|^done\|Traceback"
  $PY tools/blender/render_floor.py $p $O/$p-tall.png 1200 1800 64 tall 2>&1 | grep -i "error\|^done\|Traceback"
done
echo FLOORS-DONE
$PY tools/blender/render_views.py $O/views 3,4,5,6,7,8,9,10,11,12,13,14,15,16,17 3072 24 2>&1 | grep -i "^floor\|error\|Traceback"
echo VIEWS-DONE
$PY tools/blender/render_interior.py typical $O/interiors all 1280 720 40 2>&1 | grep -i "^office\|error\|Traceback"
echo TYPICAL-INTERIORS-DONE
$PY tools/blender/render_interior.py fourth $O/interiors 403 1280 720 40 2>&1 | grep -i "^office\|error\|Traceback"
$PY tools/blender/render_interior.py twelfth $O/interiors 1205,1213 1280 720 40 2>&1 | grep -i "^office\|error\|Traceback"
$PY tools/blender/render_interior.py third $O/interiors 301,302 1280 720 40 2>&1 | grep -i "^office\|error\|Traceback"
$PY tools/blender/render_interior.py seventeenth $O/interiors all 1280 720 40 2>&1 | grep -i "^office\|error\|Traceback"
echo ALL-DONE
