# OwlFly integrated Journey candidate — phases 2–5
## Goal and boundaries
Continue the approved Journey / SkyWeave / SkySync / Geography design from the
phase-1 commit b6feba9348c9d36a67157e2df1bafe9a391b4239 (draft PR #64).
Production main, website and store submissions are outside this candidate.
Phase-1 PR CI passed 139 tests, Chromium actual flight, candidate website and
Android bundle; Android store screenshot emulator disconnected, WebKit was
cancelled during browser installation and iOS simulator job was cancelled.
Do not treat that as handset acceptance.

## Integrated candidate
- San Antonio: First Light, Rooftop Rhythm, The River Curve, SkyWeave, Above
  the City (120/180/240/300/360 virtual metres).
- Seattle: Sound Crossing, Cloudline, Needle and Sky (120/180/240 m), a
  deliberately shorter second bundled chapter; unlocks after San Antonio.
  More cities and downloadable packs remain future content.
- First two routes keep their phase-1 geometry and route version; Endless
  controls, legacy geometry, score and fracture behavior are untouched.
- PR #38's five-size, one-at-a-time authoring vocabulary is reconciled as a
  separate SkyWeave entity used only for later Journey routes. The renderer
  consumes its exact image rectangles; lethal bands use committed PNG bottom
  and rooftop profiles plus source-alpha cloud upper contours. Those profiles
  are approximations with fairness insets, not pixel-perfect physics. All
  stages require complete mandatory clears, regardless of optional Drift.
- Drift is a distinct moving diamond inside a safe formation envelope; the
  active-route distance owns its deterministic motion and one-shot collection.
  It alone plays Journey's score sound. Best optional count and two city
  stamps are derived from local records; no monetary or support eligibility.
- Original stylized procedural city scenery, postcards, landmarks and stamps
  are drawn from the OwlFly source (no map imagery, third-party art, copied
  photography or landmark logos). The city art layer is decorative. Existing
  original sprite assets and their shipped profiles remain in use.
- SkySync is opt-in manually chosen approximate **US airport area** weather;
  eight station choices are independent of city chapter. No geolocation
  permission, exact coordinates or account. NWS public observations latest
  endpoint, ordinary browser User-Agent, no secret, no background polling.
  Requests omit credentials/referrer. Only normalized category, observed
  timestamp, chosen station and consent are held locally. Snapshot is frozen
  at ready; timeout/unknown/denial-by-opt-out/quota/offline use default or
  permitted last-known sky. Reduced motion removes particle animation.
  A 30-second minimum manual refresh interval, five-minute failure backoff,
  and one-hour recent cache refresh threshold bound traffic. Recent <=3h;
  stale 3–24h only with consent. No weather impacts physics.
- For provider selection: NWS offers free open data for any purpose and uses
  rate limiting/ordinary User-Agent identification; client queries one
  station observation at a time. Open-Meteo's no-cost API is non-commercial;
  production commercial access would require a paid arrangement. No purchase
  is made. NWS has US-only coverage and live CORS/device availability must be
  physically checked. Links checked December 22, 2026:
  https://www.weather.gov/documentation/services-web-api
  https://open-meteo.com/en/pricing
- Public support is always available from the flight chooser or website;
  education/referrals only (211, Texas 211, federal Lifeline, practical
  offline checklist). Content checked against official 211.org,
  211texas.org and lifelinesupport.org on Dec 22, 2026. No score, purchase,
  contacts permission or disclosure of hardships. No aid is guaranteed,
  and external contacts require a functioning network or borrowed access.
- Native bundle and previously installed browser release work without
  connectivity. Pages-only prepare script generates revisioned URLs and
  SHA-256 manifest of all first-party runtime assets; worker caches a complete
  verified release before claiming and retains network-first behavior.
  External resources and weather never enter this cache. A first-ever offline
  browser visit cannot download the game; browser storage eviction can remove
  the pack. No native permission or signing changes.

## Verification
Run `npm run build && npm run test && npm run eval:gate && npm run eval:visual`.
Unit tests cover actual fixed-step trajectories in every level, old saves,
size classes, pickup bounds/idempotence, weather, corruption, and fallback.
The prepared Pages browser smoke flies every stage using normal controls
with a fixture for NWS, tests cold offline reload, support and weather opt-out,
and captures city stamps and atlas screenshots. The separate legacy browser
smoke preserves the branded entrance and Endless launch/crash behavior.
Review GitHub Actions evidence at the exact candidate head; verify physics
and visual near-misses on both Samsung A03s/A156E and actual iPhone. Real NWS
network behavior, physical device touch/frame pacing, store disclosures and
release promotion are separate gates, not implied by simulated flight.
PowerShell build list is updated but requires execution on a Windows host.

## Rollback
Before merge: original phase-1 commit is retained in candidate history and
main is unchanged. Revert the integrated commit to return to phase 1, not the
older PR #38. User progress is additive; later version-1 records remain
readable by the integrated release, and older builds ignore unknown stages.
For a website rollback after approval/deploy, rebuild from the chosen commit
with a fresh release-specific worker; verify served asset hash and cache
transition. No support promises or weather credentials to unwind.
