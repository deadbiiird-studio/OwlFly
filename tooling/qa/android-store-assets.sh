#!/usr/bin/env bash
set -euo pipefail

apk=android/app/build/outputs/apk/debug/app-debug.apk
test_apk=android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
mkdir -p store-review
cp store/google-play/{icon-512.png,feature-graphic.png} store-review/
cp docs/STORE_LISTING.md store-review/
{
  echo 'Status: DEBUG candidate screenshots; visually review and verify the selected signed release before submission.'
  git rev-parse HEAD
  sha256sum "$apk" web/game.js web/style.css web/privacy.html
} > store-review/source-and-hashes.txt
# The earlier 1080x1920 software-rendered emulator took 15–40s per touch/capture
# and disconnected. Preserve the phone aspect ratio and ~411dp width while
# reducing the actual pixel workload. Record the actual emulator API separately.
{
  echo "Device API: $(adb shell getprop ro.build.version.sdk | tr -d '\r')"
  echo "Android version: $(adb shell getprop ro.build.version.release | tr -d '\r')"
  adb shell dumpsys webviewupdate
} > store-review/device-environment.txt
adb shell wm size 720x1280
adb shell wm density 280
adb shell wm size
adb shell wm density
adb install -r "$apk"
adb install -r "$test_apk"

frames=(00-before-privacy 01-menu 02-countdown 03-flight 04-restart 99-failure)
adb logcat -v threadtime -s AndroidRuntime:E OwlFlyStoreAssets:I chromium:E > store-review/webview-logcat.txt &
logcat_pid=$!
collector_pid=
stop_file=store-review/.collector-stop
rm -f "$stop_file"
cleanup() {
  if [[ -n "$collector_pid" ]]; then
    kill "$collector_pid" 2>/dev/null || true
    wait "$collector_pid" 2>/dev/null || true
  fi
  kill "$logcat_pid" 2>/dev/null || true
  wait "$logcat_pid" 2>/dev/null || true
  sha256sum store-review/*.png > store-review/image-hashes.txt
}
trap cleanup EXIT

pull_frame() {
  local frame="$1" out="store-review/$1.png"
  [[ ! -s "$out" ]] || return 0
  # Java announces an atomic rename, so a partial in-progress PNG is never exported.
  if grep -Fq "CAPTURE $frame" store-review/webview-logcat.txt; then
    if timeout 20s adb exec-out run-as com.owlfly.game cat "files/store-review/$frame.png" > "$out.part" 2>/dev/null &&
       python3 -c 'import sys;from pathlib import Path;b=Path(sys.argv[1]).read_bytes();assert b[:8]==b"\x89PNG\r\n\x1a\n" and b[-8:-4]==b"IEND"' "$out.part"; then
      mv "$out.part" "$out"
      echo "Collected native screenshot: $frame"
    else
      rm -f "$out.part"
    fi
  fi
}
# Save completed screenshots as they are produced, before any late device shutdown.
(
  trap - EXIT
  while [[ ! -e "$stop_file" ]]; do
    for frame in "${frames[@]}"; do pull_frame "$frame"; done
    sleep 3
  done
) &
collector_pid=$!

set +e
timeout 300s adb shell am instrument -w -e class com.owlfly.game.StoreAssetsTest,com.getcapacitor.myapp.ExampleInstrumentedTest com.owlfly.game.test/androidx.test.runner.AndroidJUnitRunner | tee store-review/instrumentation.txt
instrument_status=${PIPESTATUS[0]}
set -e
touch "$stop_file"
wait "$collector_pid" 2>/dev/null || true
collector_pid=
rm -f "$stop_file"
for frame in "${frames[@]}"; do pull_frame "$frame"; done
# Do not treat recovered diagnostic output as a passing native test.
test "$instrument_status" -eq 0
grep -Fq 'OK (2 tests)' store-review/instrumentation.txt
grep -Fq 'PASS local privacy policy opened and returned to menu' store-review/webview-logcat.txt
grep -Fq 'PASS Home returned to menu' store-review/webview-logcat.txt
for frame in 01-menu 02-countdown 03-flight 04-restart; do
  test -s "store-review/$frame.png"
done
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
