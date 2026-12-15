# OwlFly — living impression screen

Owner direction: retain the current wordmark and Fly button, replace the elaborate splash with a tasteful marker, keep the scene fixed, and use the owl as the moving element.

- Startup: silent three-facet mark, 800 ms (350 ms reduced motion). No slogan or studio credit. Public landing page uses the same mark; its existing Fly link still opens the player.
- Game menu: existing owl frames loop left to right in the upper band over a stationary skyline, including clouds. No change to wordmark, button, controls or game physics.
- Fly: reset owl to lower-right, mirror the sprite, travel right to left for 1.1 seconds, then enter existing countdown. The original Fly gesture unlocks audio before the transition; repeated input is guarded. Backgrounding cancels departure and does not start a hidden run. Reduced motion uses a stationary owl and immediate countdown handoff. Restarts bypass the menu transition.
- Verification: source and generated bundle synchronized; new browser checks measure both directions and lower-band positioning. CI screenshots and physical-device review pending. No publishing or version change.

## Cloud tail timing refinement
A cosmetic wake starts only after the actual cloud trailing contour crosses the owl's horizontal center. Over approximately 340 ms, its peak curls below the owl's current elevation where screen space permits and then fades. The effect stays behind the owl, uses translucent mist, and does not change hazard geometry, movement, scoring, or difficulty. Disabled with reduced motion and debug hitboxes. New geometry regression test verifies activation, peak depth, expiration, and nonmutation. Visual feel and actual device performance still need review.
