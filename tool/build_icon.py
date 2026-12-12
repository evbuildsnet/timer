"""Render the iOS and web icons from assets/icon.svg.

Requires ImageMagick. Run: uv run --with resvg-py python tool/build_icon.py
"""

import json
import subprocess
from pathlib import Path

import resvg_py

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "ios/Runner/Assets.xcassets/AppIcon.appiconset"
WEB = ROOT / "web"
source = resvg_py.svg_to_bytes(svg_path=str(ROOT / "assets/icon.svg"))


def render(path: Path, pixels: int) -> None:
    subprocess.run(
        ["magick", "png:-", "-resize", str(pixels), "-strip", f"PNG24:{path}"],
        input=source,
        check=True,
    )


for entry in json.loads((CATALOG / "Contents.json").read_text())["images"]:
    points = float(entry["size"].split("x")[0])
    scale = int(entry["scale"].removesuffix("x"))
    render(CATALOG / entry["filename"], round(points * scale))

for entry in json.loads((WEB / "manifest.json").read_text())["icons"]:
    render(WEB / entry["src"], int(entry["sizes"].split("x")[0]))

render(WEB / "icons/apple-touch-icon.png", 180)
render(WEB / "favicon.png", 32)
