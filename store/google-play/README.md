# Google Play listing assets

- `icon-512.png`: the current OwlFly icon, unchanged pixels in fully opaque RGBA (512 × 512).
- `feature-graphic.png`: 1024 × 500 RGB PNG composed from the packaged Twilight skyline, wordmark and owl flight sprite. Promotional art, not a claimed screenshot.
- `source-assets.json`: fingerprints of the exact source artwork. If artwork changes, regenerate and re-review the store graphics with the new build.
- Alt text for the feature graphic: “OwlFly wordmark and an owl flying above a violet city skyline.”

The **OwlFly Android store asset review** Actions workflow installs the candidate APK on an Android emulator, uses actual native touches to check privacy navigation and Fly, and captures three unaltered Android screen images. Download its artifact for the selected commit. It includes the APK and source hashes, images, listing copy and instrumentation result (the APK itself is available from the Android bundle workflow).

The screenshots are not approved merely because the workflow passes. Open the images and choose those that clearly show the current menu and gameplay. Confirm that the final signed production AAB contains the same web bundle, style, policy and art; install the selected Play build on a device and recapture if anything differs. Do not use old browser images, concept screenshots or unreleased features. Confirm the uploaded graphics and edited copy in Play Console independently.

Reference: https://support.google.com/googleplay/android-developer/answer/9866151
