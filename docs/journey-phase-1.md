# OwlFly Journey — phase 1 candidate

This is the first implementation stage of the Journey/SkyWeave design.
The original title screen and Endless scoring, flight controls, impact/fade,
and player-controlled restart remain. Fly opens a mode/route chooser.

## Playable scope
- First Light (120 game metres, four authored encounters) and Rooftop Rhythm
  (180 game metres, seven authored encounters). The first is unlocked by
  default; the second unlocks after verified arrival on the first.
- San Antonio is the proposed first region, not a claim that existing generic
  obstacle sprites accurately depict its skyline. City artwork remains a
  later gate. Both routes reuse the existing visual and collision assets.
- Fixed distance increases only during active flight. Ready, pause, crash and
  arrival cannot advance distance. For completion, all collision bands in all
  authored encounters must be behind the owl; any collision wins over arrival.
- Crash restarts the same route at zero; completing creates one receipt and
  unlocks the next route. A visible finish marker precedes the arrival panel.
- Progress is stored separately under owlfly_journey_v1; no changes to Endless
  high score or achievements. No location permission, account or network call.
  A loaded session can complete offline. Cold offline web launch is not
  promised; it requires its own cache design.
- No new score rewards, SkyWeave moving decision pickups, live weather,
  location detection or geographically accurate landmarks. These are staged
  design work, not silently enabled by this candidate.

## Verification and promotion
- Rebuild with npm run build; the checked-in generated web/game.js must match.
- npm run test covers both routes at six flight bands, actual sprite collision
  bands, collision-first ordering, ready/reset, unlocks, persistence and storage
  failure. Existing Endless tests must remain green.
- npm run eval:gate and npm run eval:visual protect the original gameplay.
- PR Chromium smoke exercises both mode selection and a real First Light flight
  using normal inputs, offline arrival, and persistence after reload.
- Native Android/iOS phone testing and visual approval remain required before
  a production promotion. Do not merge/deploy solely on simulation evidence.
- Rollback by reverting the isolated Journey candidate commit; the separate
  versioned storage key can remain without affecting Endless.
