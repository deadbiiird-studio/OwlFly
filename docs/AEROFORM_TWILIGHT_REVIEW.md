# Aeroform Twilight — review and release evidence

Date: 2026-12-10 (Central Time). Baseline: main at 00603d7 (PR #33 merged).

## Intent and scope

Implement the owner-selected Aeroform Twilight direction on the public site and shared browser/Capacitor game menu. No owl background; retain existing owl app icons. A custom vector wordmark, violet night, moon, restrained clouds, rooftops and an amber hexagonal Fly control. The vector art is an implementation interpretation of the approved concept, not an exact reproduction of its rendered 3D imagery. No new leaderboard, difficulty, or settings controls.

## Architecture and decisions

- The game entrance uses a local SVG wordmark and real native HTML button. Existing click/keyboard handlers are unchanged. The Twilight class is removed on start/hide; options-only view retains its previous appearance.
- Portrait and landscape have separate lightweight vector scenery; limited cloud motion honors prefers-reduced-motion. No external fonts, services or dependencies. Existing Android icons and native resources are unchanged.
- The website keeps its established landing page, guide, privacy link and separate player. The hero uses the same local wordmark, scenery and button chrome. The landing page has a brief visual-only studio introduction; player/Android keep the existing 2.5s audio-aware studio intro (1.2s reduced-motion). Browser autoplay policy may silence the game cue; no attempt to bypass it. The landing intro is intentionally silent. Two separate introductions may be seen if navigating from landing to player.
- GitHub Pages creates play.html from the original game entrypoint; the public root remains the landing page. Capacitor continues to package web/index.html as the game. No change to package identity, signing, version, flight logic, collision, scoring, spawner, physics, renderer, countdown or audio implementation.
- Public audit checks the new hero wordmark marker instead of the old slogan; existing game and policy checks remain. Landing CSS receives the same deployment-revision cache busting as the player.

## Local verification

- Production bundle regenerated with npm run build.
- Final full test suite: 104 passed, 0 failed, 0 skipped (npm test).
- Headless Chrome 148 on Chromebook: all four viewport checks passed (360x640, 384x832, 832x384, 1280x720). Wordmark and Fly centered to within two pixels, no overlap/clipping, single menu button, at least 48px button height. Trusted mouse click enters existing round/HUD flow and removes Twilight menu class. Homepage visual intro appears and dismisses; guide, privacy and player link remain. No uncaught browser runtime exceptions.
- [Portrait menu](evidence/aeroform-twilight/menu-384x832.png), [landscape menu](evidence/aeroform-twilight/menu-832x384.png), [public homepage](evidence/aeroform-twilight/home-384x832.png), [browser smoke log](evidence/aeroform-twilight/browser-smoke.txt).
- Browser smoke reproduction: run npm run build; set OWLFLY_CHROME_BIN to installed Chrome/Chromium path; run node tooling/qa/twilight-browser-smoke.cjs from repository root. Node 22 and Python 3 required (older Node requires an available ws module); optional OWLFLY_SMOKE_PORT and OWLFLY_SMOKE_OUT. This local smoke loads the original player shell and home.html separately; production routing is verified by deployment workflow.

## Release gates / remaining unknowns

1. Owner visual review of the implementation screenshots and approval of this PR.
2. GitHub gameplay regression, Android debug packaging, and iOS preflight checks must finish successfully. Local Chromebook has no Java/Android SDK and no connected ADB device. No APK/AAB or physical Android validation claimed.
3. After merge, verify deployed owlfly.app and play.html on real phone; confirm intro, Fly, countdown/start/restart, tap/hold/release, audio lifecycle and return-to-menu. Confirm visual parity in debug APK before signing.
4. Android distribution requires a new release build with an eligible version code, signing and Play Console upload/review. No Play upload or version bump performed in this UI-only PR. Existing closed-testing app remains unchanged until a release is installed.
5. If regressions arise, revert the PR and redeploy/rebuild from prior main. Never merge old UI or gameplay drafts indiscriminately.

## CI correction — December 10, 2026 (Central)

Initial PR #46 commit 77e0e33 passed Android debug packaging and gameplay regression. Two verification jobs failed:

- [Public audit](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48680958593/job/149748037703): the branch push ran a live-domain check before deployment. The apex home, player, game and privacy all returned HTTP 200; the deployed homepage was still the previous design. The audit now has a candidate-only PR job and retains a strict live audit after successful main deployment (or manual main dispatch), including the new wordmark and game bundle markers.
- [iOS simulator](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48680964066/job/149631373976): the [uploaded screenshot](https://github.com/deadbiiird-studio/OwlFly/actions/runs/48680964066/artifacts/16473009954) was inspected and visibly shows the complete Twilight menu with Fly. The old Vision OCR gate was searching for obsolete Start Flight text. The updated gate recognizes the standalone Fly label in the expected control region and logs recognized text; it still fails if the label is absent. iOS package checks now byte-compare the four new SVG assets too. A fresh macOS run must confirm OCR and the subsequent device archive; neither is claimed complete.
- The audit also reported a certificate hostname mismatch for www.owlfly.app, previously informational. Apex owlfly.app returned HTTP 200 over HTTPS. DNS/certificate settings were not changed.
- No game runtime or menu art was modified in this CI correction. The failed checks were not bypassed; the checks now target the correct release phase and actual UI.

Local correction verification: candidate shell gate passed; 106/106 full tests passed; shell syntax and git diff checks passed.
