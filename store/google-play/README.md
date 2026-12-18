# Google Play listing assets

- `icon-512.png`: the current OwlFly icon, unchanged pixels in fully opaque RGBA (512 × 512).
- `feature-graphic.png`: 1024 × 500 RGB PNG composed from the packaged Twilight skyline, wordmark and owl flight sprite. Promotional art, not a claimed screenshot.
- `source-assets.json`: fingerprints of the exact source artwork. If artwork changes, regenerate and re-review the store graphics with the new build.
- Alt text for the feature graphic: “OwlFly wordmark and an owl flying above a violet city skyline.”

The **OwlFly Android store asset review** Actions workflow installs the candidate APK on an Android emulator, uses actual native touches to check privacy navigation and Fly, and captures four unaltered Android screen images (menu, countdown, flight and automatic restart evidence). Download its artifact for the selected commit. It includes the APK and source hashes, images, listing copy and instrumentation result (the APK itself is available from the Android bundle workflow).

The store-capture emulator defaults to Android 15 (API 35), while the APK continues targeting API 36. The workflow records the actual device API and WebView version; a manual API 36 run remains available. API-36 emulator runs encountered host disconnects and a WebView callback/renderer failure, so a real-device smoke test on Android 16 or later is required before production distribution. A passing API 35 capture is not an API 36 runtime result.

The screenshots are not approved merely because the workflow passes. Open the images and choose those that clearly show the current menu and gameplay; the automatic-restart frame is diagnostic evidence and need not be uploaded if it duplicates the countdown. Capture a second gameplay screenshot with distinct obstacles and an actual score on a physical device if needed. The Android bundle workflow verifies each packaged web/game asset in the APK and signed AAB against the checkout and records its SHA-256. Confirm the screenshots are from the same selected source revision; install the selected Play build on a device and recapture if anything differs. Do not use old browser images, concept screenshots or unreleased features. Confirm the uploaded graphics and edited copy in Play Console independently.

Reference: https://support.google.com/googleplay/android-developer/answer/9866151
