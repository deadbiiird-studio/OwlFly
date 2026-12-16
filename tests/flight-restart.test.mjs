import test from "node:test";
import assert from "node:assert/strict";
import { RoundCountdown, roundImpactAt, ROUND_IMPACT_HOLD, ROUND_FADE_OUT, ROUND_REVEAL_SECONDS } from "../src/engine/countdown.js";
import { Owl } from "../src/engine/entities/owl.js";

test("impact holds the collision before fading and restarting", () => {
  assert.deepEqual(roundImpactAt(0), { fade: 0, restart: false });
  assert.deepEqual(roundImpactAt(ROUND_IMPACT_HOLD), { fade: 0, restart: false });
  const middle = roundImpactAt(ROUND_IMPACT_HOLD + ROUND_FADE_OUT / 2);
  assert.ok(Math.abs(middle.fade - 0.5) < 1e-9);
  assert.equal(middle.restart, false);
  assert.deepEqual(roundImpactAt(ROUND_IMPACT_HOLD + ROUND_FADE_OUT + 0.01), { fade: 1, restart: true });
  assert.equal(ROUND_REVEAL_SECONDS, 0.20);
});

test("fixed-step impact completes without an extra frame from rounding", () => {
  let elapsed = 0;
  for (let i = 0; i < 33; i++) elapsed += 1 / 60;
  assert.equal(roundImpactAt(elapsed).restart, true);
});

test("countdown resets to a fresh three-second sequence", () => {
  const countdown = new RoundCountdown();
  assert.equal(countdown.label, "3");
  assert.equal(countdown.advance(1), 2);
  assert.equal(countdown.advance(1), 1);
  assert.equal(countdown.advance(1), 0);
  assert.equal(countdown.finished, true);
  countdown.reset();
  assert.equal(countdown.label, "3");
  assert.equal(countdown.finished, false);
});

test("owl uses a coherent flap sequence, then coasts", () => {
  const owl = new Owl();
  assert.equal(owl.wingFrameIndex, null);
  owl.flap();
  assert.equal(owl.wingFrameIndex, 2);
  owl.update(0.06);
  assert.equal(owl.wingFrameIndex, 1);
  owl.update(0.04);
  assert.equal(owl.wingFrameIndex, 0);
  owl.update(0.05);
  assert.equal(owl.wingFrameIndex, 1);
  owl.update(0.04);
  assert.equal(owl.wingFrameIndex, null);
  owl.kill();
  owl.reset();
  assert.equal(owl.alive, true);
  assert.equal(owl.rot, 0);
  assert.equal(owl.wingFrameIndex, null);
});
