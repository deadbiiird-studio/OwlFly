"""Generate all OwlFly launcher and web icons from the shared brand artwork.

Requires Inkscape on PATH and Pillow. Run from any directory.
"""
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "tools/owlfly-icon.svg"
RES = ROOT / "android/app/src/main/res"
NS = "http://www.w3.org/2000/svg"


def render(svg, png):
    subprocess.run([
        "inkscape", str(svg), "--export-type=png",
        f"--export-filename={png}", "--export-width=1024", "--export-height=1024"
    ], check=True, stdout=subprocess.DEVNULL)


def write(im, path, size, *, opaque=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    im = im.resize((size, size), Image.Resampling.LANCZOS)
    if opaque:
        im = im.convert("RGB")
    im.save(path, optimize=True)


def main():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        master_path = tmp / "master.png"
        render(ART, master_path)
        master = Image.open(master_path).convert("RGBA")

        # Android's adaptive mask has a central 66dp safe area in a 108dp
        # foreground. Keep the complete owl and orbit inside that area.
        ET.register_namespace("", NS)
        foreground = ET.parse(ART)
        root = foreground.getroot()
        root.remove(root.find(f"{{{NS}}}g[@id='background']"))
        root.find(f"{{{NS}}}g[@id='mark']").set("transform", "translate(46.08 46.08) scale(.82)")
        svg_path = tmp / "foreground.svg"
        foreground.write(svg_path, encoding="utf-8", xml_declaration=True)
        foreground_path = tmp / "foreground.png"
        render(svg_path, foreground_path)
        mark = Image.open(foreground_path).convert("RGBA")

        mask = Image.new("L", master.size)
        ImageDraw.Draw(mask).ellipse((0, 0, 1023, 1023), fill=255)
        round_icon = master.copy()
        round_icon.putalpha(mask)

        for size in (192, 512):
            write(master, ROOT / f"web/assets/icons/icon-{size}.png", size, opaque=True)
        write(master, ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png", 1024, opaque=True)
        for density, scale in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
            dest = RES / f"mipmap-{density}"
            write(master, dest / "ic_launcher.png", int(48 * scale))
            write(round_icon, dest / "ic_launcher_round.png", int(48 * scale))
            write(mark, dest / "ic_launcher_foreground.png", int(108 * scale))


if __name__ == "__main__":
    main()
