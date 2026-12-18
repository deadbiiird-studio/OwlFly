#!/usr/bin/env python3
"""Fail closed if the APK/AAB's actual game payload differs from the reviewed web files."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from zipfile import ZipFile

root = Path(__file__).resolve().parents[2]
web = root / "web"
package = Path(sys.argv[1])
prefix = "base/assets/public/" if package.suffix == ".aab" else "assets/public/"
if package.suffix not in {".aab", ".apk"}:
    raise SystemExit("Expected .apk or .aab")
expected = [
    web / name for name in ("index.html", "game.js", "style.css", "privacy.html", "manifest.webmanifest")
]
expected += sorted(p for p in (web / "assets").rglob("*") if p.is_file() and not any(part.startswith(".") for part in p.relative_to(web).parts))
if len(expected) < 20:
    raise SystemExit("Incomplete source game asset directory")
if 'id="game"' not in (web / "index.html").read_text(encoding="utf-8") or './game.js' not in (web / "index.html").read_text(encoding="utf-8"):
    raise SystemExit("Android entrypoint is not the actual game")

def digest(data):
    return sha256(data).hexdigest()

files = {}
with ZipFile(package) as bundle:
    names = set(bundle.namelist())
    for source in expected:
        name = source.relative_to(web).as_posix()
        key = prefix + name
        if key not in names:
            raise SystemExit(f"Missing packaged game asset: {key}")
        actual = digest(bundle.read(key))
        want = digest(source.read_bytes())
        if actual != want:
            raise SystemExit(f"Stale or mismatched packaged asset: {key}")
        files[name] = actual
    native = sorted(n for n in names if n.endswith(".so"))
    # This game is Java/WebView + JS only. An introduced native SDK requires a
    # fresh review of its ELF alignment, 16 KB compatibility and data handling.
    if native:
        raise SystemExit("Unreviewed native libraries in candidate: " + ", ".join(native))

print(json.dumps({
    "package_file": package.name,
    "package_sha256": digest(package.read_bytes()),
    "verified_game_files": len(files),
    "native_libraries": native,
    "game_sha256": files,
}, indent=2))
