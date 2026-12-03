#!/usr/bin/env bash
# Re-extracts everything we use from the brochure PDF into source/extracted/.
# Needs poppler-utils (pdfimages, pdftoppm). The logo cut-out is made by tools/logo_cutout.py.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p source/extracted
pdfimages -j source/brochure.pdf source/extracted/img
pdftoppm -r 300 -png -f 1 -l 1 source/brochure.pdf source/extracted/cover
