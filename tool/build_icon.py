"""Renders the app icon SVG from the same Roboto Flex numerals the app uses.

Run: uv run --with fonttools python -I tool/build_icon.py <out.svg>
"""

import sys
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
font = instancer.instantiateVariableFont(
    TTFont(ROOT / "tool/fonts/RobotoFlex.ttf"),
    {"opsz": 144, "YTFI": 788, "wdth": 65, "wght": 830, "GRAD": 0, "slnt": 0},
)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()

paths, x = [], 0
for ch in "25":
    name = cmap[ord(ch)]
    pen = SVGPathPen(glyphs)
    glyphs[name].draw(pen)
    paths.append((pen.getCommands(), x))
    x += font["hmtx"][name][0]
bounds = BoundsPen(glyphs)
glyphs[cmap[ord("8")]].draw(bounds)
top = bounds.bounds[3]

size = 1024
ink_w = x
scale = size * 0.69 / ink_w
height = top * scale
ox = (size - ink_w * scale) / 2
baseline = size * 0.5 + height / 2
numerals = "".join(
    f'<path transform="translate({ox + gx * scale:.1f},{baseline:.1f}) scale({scale:.4f},{-scale:.4f})" d="{d}"/>'
    for d, gx in paths
)
crest = "M-20 585 C300 284 580 786 1044 430"
threads = "".join(
    f'<path d="M-20 {585-i*4} C300 {284+i*7} 580 {786-i*8} 1044 {430+i*6}" '
    f'stroke="url(#light)" stroke-width="2.5" fill="none" opacity="{0.9-i/42:.2f}"/>'
    for i in range(1, 32)
)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>
  <linearGradient id="night" x2="0" y2="1">
    <stop stop-color="#06091f"/><stop offset=".55" stop-color="#152374"/><stop offset="1" stop-color="#100e42"/>
  </linearGradient>
  <linearGradient id="light">
    <stop stop-color="#27faff"/><stop offset=".45" stop-color="#397aff"/><stop offset="1" stop-color="#ac55ff"/>
  </linearGradient>
  <linearGradient id="ice" x2="1" y2=".3">
    <stop stop-color="#49efff"/><stop offset="1" stop-color="#c6b0ff"/>
  </linearGradient>
  <clipPath id="under"><path d="{crest} V1040 H-20 Z"/></clipPath>
  <filter id="glow" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="54"/></filter>
</defs>
<rect width="1024" height="1024" fill="url(#night)"/>
<path d="{crest} V1040 H-20 Z" fill="#203CC3"/>
<path d="{crest}" stroke="url(#light)" stroke-width="130" fill="none" filter="url(#glow)"/>
{threads}
<g fill="#f5fcff">{numerals}</g>
<g fill="url(#ice)" clip-path="url(#under)">{numerals}</g>
<path d="{crest}" stroke="white" stroke-width="10" fill="none"/>
</svg>'''
Path(sys.argv[1]).write_text(svg)
