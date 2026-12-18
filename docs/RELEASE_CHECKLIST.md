# Release Checklist (OwlFly)

## Core Gameplay

- [ ] No crashes during full run cycles
- [ ] Collision feels fair and consistent
- [ ] Gap sizes are readable with new sprites
- [ ] Building rooftops and cloud collision edges feel fair
- [ ] Cloud top visibility is clear

---

## Visual Identity

- [ ] Clouds render correctly (no stretch artifacts)
- [ ] Cloud and building motion remains coherent
- [ ] No missing textures / broken paths
- [ ] Owl animation synced with gameplay

---

## UI / UX

- [ ] Game fills full screen on device
- [ ] HUD properly anchored (not following owl incorrectly)
- [ ] Menu → countdown → flight → collision pose/fade → automatic countdown; Home returns to menu
- [ ] No duplicate UI elements

---

## Audio

- [ ] Music and SFX remain balanced through collision and automatic restart
- [ ] Audio triggered once per event
- [ ] Audio loads correctly on mobile

---

## Build / Platform

- [ ] `web/game.js` builds successfully
- [ ] APK package evidence verifies byte-for-byte game payload after Capacitor sync; no unreviewed native libraries.
- [ ] Final signed AAB package evidence verifies the same game files, manifest, and upload-certificate SHA-256.
- [ ] App icon appears correctly on device
- [ ] App runs fullscreen on Android

---

## Testing

- [ ] Internal testers can install and run
- [ ] Feedback channel exists (form/email)
- [ ] Major bugs logged and triaged

---

## Store Prep

- [ ] Verify `store/google-play/icon-512.png` and `feature-graphic.png` against the selected Android build.
- [ ] Capture and visually review Android screenshots from the selected candidate (not web or concept screenshots).
- [ ] Check the production store description against `docs/STORE_LISTING.md`.
- [ ] Open Privacy Policy from the game main menu, confirm local policy loads offline and return to the game; verify the public URL in Play Console.

---

## Final Gate

- [ ] Game feels intentional (not clone-like)
- [ ] At least one standout visual/mechanic present

## Production signing and Google Play
- [ ] Candidate 1.0.5 / versionCode 6 is provisional until the owner confirms the highest versionCode ever uploaded across all Play tracks. If 6 or higher was used, bump the candidate and rerun checks. The signing job refuses a reused or lower code.
- [ ] Confirm production access, testing eligibility and current track in Play Console.
- [ ] Complete App content declarations: privacy URL, ads, target audience, content rating, app access, and Data safety; be accurate about device-local progress and any hosting logs. No ads or purchases are integrated in this candidate.
- [ ] Confirm existing registered upload certificate fingerprint; use the existing upload key, never a new app identity or replacement key without approval.
- [ ] Manually dispatch Android bundle workflow from main with sign_release=true, highest_play_version_code and the expected upload certificate SHA-256.
- [ ] Verify the signed AAB evidence and run final physical Android smoke checklist; then upload the same signed bundle for owner-approved submission.
- [ ] Verify the app-signing certificate (not upload key) matches the public assetlinks.json fingerprint.
