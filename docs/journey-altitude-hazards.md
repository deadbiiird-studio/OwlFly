# OwlFly — altitude decisions & open-sky hazards
Candidate on top of merged PR #64. Main changes only after an explicit release decision.

## Design
The original pipe-model Endless collision extends cloud bands to screen top.
The advanced Journey SkyWeave engine already uses floating visible contours,
but their non-overlapping layouts permit a nearly constant middle-flight
rhythm. Leave Endless and First Light/Rooftop Rhythm completely unchanged.

- **Overpass:** a broad floating cloud overlaps the tall rooftop at its
  centre, so the player must climb over both. Nothing collides in the upper
  empty air. Within the authored center section, there is no lower bypass.
- **Ceiling bank:** overlapping source cloud sprites actually reach the top
  edge; the real visible contours create a mandatory lower corridor above a
  building. No invisible column is added. Sprite fallback draws the actual
  bands. Original cloud wake is suppressed on new formations so it does not
  imply a lethal surface where there is none.
- **Open-sky saucer:** original procedural two-ellipse UFO sprite; drift-free,
  deterministic sinusoidal vertical movement tied to the encounter's travel
  distance. No shot, pursuit, random teleport, artificial ceiling, or
  building. Its cyan canopy/rim distinguish it from gold Drift collectibles.
  Collision uses conservative interior bands of the same two visible
  ellipses. Decorative lights are inside the hull. Players can go above or
  below. Mandatory clear uses the real trailing collision edge.
- 24 authored encounter substitutions across the six advanced routes.
  Existing drift IDs/counts and finish distances unchanged. Sound Crossing
  is a shorter second-city introduction with a climb and saucer; the other
  five advanced routes require altitude changes. Geography, weather, menu,
  input timing, progression rewards, audio and native permissions otherwise
  unchanged. No difficulty randomization or live weather affecting collisions.

## Progress
Advanced routes use version 2. Existing version-1 clears and best Drift
counts are accepted for these exact route IDs, so city stamps and unlocks
are retained. Completing a version-2 route records the new version. Old
receipts cannot create a new version-2 completion. First two routes remain
version 1.

## Verification
npm run build
npm run test
npm run eval:gate
npm run eval:visual

Physics tests include 108 advanced-route flights with 33–67 ms polling jitter
and quantized public HUD distance, in addition to varied thresholds.
Physics tests use the actual fixed step, owl, director and real collision
bands. Vary the flight controller thresholds; confirm a former steady
middle-flight controller fails all advanced routes, no fixed altitude covers
both gate types, the high/low UFO paths pass, and every city can still be
completed. Browser QA adapts its normal real keyboard inputs based on the
published route geometry and visible owl height/distance; it does not write
state, seed saves, or bypass collisions. Pausing via Escape captures the
three new hazards without screenshot processing consuming flight time.
Review those screenshots and exact head CI. Physical handset testing must
check the top edge, near-misses, UFO contrast in all weather, rhythm and
difficulty with actual touch controls (especially early overpass entry).

## Rollback
Revert only this feature commit to recover the former geometry and bundle.
Prior version-1 records remain readable. A player who records a version-2
completion will require a forward-compatible rollback migration to retain
that completion in the older build (do not blindly downgrade live storage).
No release, store upload, or website deployment from this draft.
