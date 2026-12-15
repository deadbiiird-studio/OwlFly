# OwlFly — Android production release candidate gate

Date: 2026-12-14. Status: **HOLD — not approved for distribution**.

Candidate baseline: PR #46, `e49ef1f296398d82693e5ccdbe61ec9d8504dad3`. Main at review: `00603d7df0635d7d6297d4ad32f9466564ccf081`. The current candidate correction is a new commit on the PR branch; rerun checks against the final selected SHA. No release, tag, signed artifact or Play upload is implied by this document.

## Verified historical evidence (baseline only)
- [Android debug build](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48715634431): success; no current downloadable artifacts returned; signed AAB not established.
- [Gameplay regression](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48715634389): success.
- [Website candidate parity audit](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48715634331): success; does not establish live deployment.
- [iOS preflight](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48715634329): failure; Vision logged “Fly •” repeatedly, but the matcher only accepted triangle variants. This candidate adds narrow punctuation handling without removing the region or anchored word gate. Fresh macOS run required.
- Android source: com.owlfly.game, versionCode 5, versionName 1.0.4, min SDK 24, target SDK 36. Play's highest used versionCode remains unknown.

## Required before public Android release
- [ ] Owner reviews the [Twilight evidence](AEROFORM_TWILIGHT_REVIEW.md), including portrait/landscape/menu, then approves splash identity and new audio direction. Current source uses SkyGlass Partners Presents and a generated three-sweep audio cue; landing-page intro is silent. No new brand or audio approved by this correction.
- [ ] Fresh CI for final SHA: build, tests, gameplay regression, candidate parity, Android debug packaging. iOS is a separate distribution gate; document any explicitly approved Android-only scope.
- [ ] On physical Android, cold start, visual/audio intro, 20 restarts with 3–2–1–GO, tap/hold/release, collision, pause/resume, background audio stop, privacy link, and narrow screen fit. Record installed build and device; use DEVICE_SMOKE_CHECKLIST.md for test procedure, not its obsolete v3 version header. The menu has a single Fly button and Options is reached through the results flow; verify this path and privacy accessibility.
- [ ] Confirm highest Play versionCode (all tracks), choose a strictly higher unused code, update Android source and matching CI assertions together; synchronize other release metadata deliberately. Proposed 1.0.5/code 6 only if eligible; no version bump in this correction.
- [ ] Confirm Play production-access eligibility, store listing, target audience, content rating, data safety, contact and privacy disclosures. Verify network/SDK behavior before declaring collection status.
- [ ] After authorized merge, verify live apex site and player parity, www TLS/redirect, asset links and mobile routes.
- [ ] Manually dispatch signed Android bundle from main using existing registered upload key; verify AAB manifest, signing fingerprint and SHA-256. Never substitute signing credentials.
- [ ] Record candidate SHA, successful run IDs, actual version, AAB digest and physical test evidence; create draft GitHub release and attach approved artifacts only. Publish GitHub release and submit Play production only after owner approval and completed gates.

## Corrections in this candidate
- Replace stale Cactus Run listing with city-flight copy.
- Correct the observed iOS OCR punctuation mismatch. This is a verification fix, not a claim that iOS builds or distribution now pass.
- Keep gameplay, creative identity, audio, signing, version and main unchanged pending final review.


## Visual refinement — 2026-12-14
- Shared studio-neutral tagline: “From a bird’s-eye view.” on the landing and player intros; retain the three-facet emblem and approved Twilight menu. No new publisher identity asserted. The previous visual-review screenshots predate this splash change.
- Same warm text, responsive emblem sizing and violet backdrop, with compact landscape styling. iOS native launch background aligned to the Twilight dark base. Android native launch imagery and existing app icons retained pending device verification.
- Website controls guide now describes tap, hold and release. No gameplay or audio code/timing changes.
- CI now executes the responsive browser smoke and captures new portrait/landscape splash and menu screenshots. New screenshots and CI outcomes must be reviewed; this commit is not proof of passing. Physical Android and iOS presentation remain separate gates.
