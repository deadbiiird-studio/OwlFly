# OwlFly 1.0.5 — proposed Android production candidate

Status: HOLD for Play version confirmation, live deployment, signed AAB, physical-device testing and owner distribution approval. No upload authorized by this document.

## Verified baseline
- Merged source: 818c4ba97e4e65d25120a85b990dbc4893c94897 (PR #47).
- [Gameplay/visual regression](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49465305409), [Android debug](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49465305399), [iOS merged verification](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49466029483), [website candidate](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49465305343), [obstacle search](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49465305407): passed.
- [Pages deployment](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49466029491): first attempt uploaded an artifact but deployment indexed zero; second attempt indexed two identically named artifacts. This correction uses unique attempt names and bounded visibility checks; success not yet established.
- [Visual evidence](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49465305409/artifacts/16844367100) and [debug APK](https://github.com/deadbiiird-studio/OwlFly/actions/runs/49465305399/artifacts/16844342488) are baseline, not signed or new-version evidence.

## Packaging and acceptance
1. Confirm highest code in Play Console App bundle explorer and all tracks. Candidate versionName 1.0.5/code 6 is only valid if greater than that code. CI enforces operator input before signing. Android package com.owlfly.game; min API 24; target API 36. iOS and internal npm package version are unchanged.
2. Merge only after CI; validate live Pages deployment and parity audit. Confirm apex and www behavior independently.
3. Run [Android bundle workflow](https://github.com/deadbiiird-studio/OwlFly/actions/workflows/android-bundle.yml) manually on main, entering confirmed highest code. Existing upload secrets only. No Play upload.
4. Signed evidence checks JAR signature, certificate match to configured keystore (compare separately against Play upload certificate), SHA-256 and source asset bytes. Debug APK manifest metadata is checked; independently inspect signed AAB manifest with bundletool before upload.
5. Complete [device checklist](DEVICE_SMOKE_CHECKLIST.md) on actual candidate; verify Play eligibility and disclosures. No signed bundle or physical test claimed yet.
6. Draft GitHub release with approved artifact and evidence, then submit Play only with explicit approval. No release currently exists.
