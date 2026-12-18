#!/usr/bin/env bash
set -euo pipefail

apk=android/app/build/outputs/apk/debug/app-debug.apk
test_apk=android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
mkdir -p store-review
adb install -r "$apk"
adb install -r "$test_apk"
set +e
adb shell am instrument -w -e class com.owlfly.game.StoreAssetsTest,com.getcapacitor.myapp.ExampleInstrumentedTest com.owlfly.game.test/androidx.test.runner.AndroidJUnitRunner | tee store-review/instrumentation.txt
instrument_status=${PIPESTATUS[0]}
set -e
# Preserve diagnostic captures on a failed test without treating them as approved screenshots.
for frame in 00-before-privacy 99-failure; do
  if adb shell run-as com.owlfly.game test -f "files/store-review/$frame.png"; then
    adb exec-out run-as com.owlfly.game cat "files/store-review/$frame.png" > "store-review/$frame.png"
  fi
done
test "$instrument_status" -eq 0
grep -Fq 'OK (2 tests)' store-review/instrumentation.txt

for frame in 01-menu 02-countdown 03-flight 04-restart; do
  adb exec-out run-as com.owlfly.game cat "files/store-review/$frame.png" > "store-review/$frame.png"
done
cp store/google-play/{icon-512.png,feature-graphic.png} store-review/
cp docs/STORE_LISTING.md store-review/
# Check file formats; human visual review still required before upload.
python3 - <<'PY'
from pathlib import Path
import struct
for file in Path("store-review").glob("*.png"):
    data = file.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n" and data[-8:-4] == b"IEND", file
    w, h, depth, color = struct.unpack(">IIBB", data[16:26])
    assert depth == 8, file
    if file.name == "icon-512.png":
        assert (w,h,color) == (512,512,6) and len(data) <= 1024*1024, file
    elif file.name == "feature-graphic.png":
        assert (w,h,color) == (1024,500,2), file
    else:
        assert color == 2 and min(w,h) >= 320 and max(w,h) <= 3840 and max(w,h) <= 2*min(w,h), file
    print(f"{file}: {w}x{h}, PNG color type {color}")
PY
{
  echo 'Status: DEBUG candidate screenshots; visually review and verify the selected signed release before submission.'
  git rev-parse HEAD
  sha256sum "$apk"
  sha256sum web/game.js web/style.css web/privacy.html store-review/*.png
} > store-review/source-and-hashes.txt
