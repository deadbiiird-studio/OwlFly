import test from "node:test";
import assert from "node:assert/strict";
import { RNG } from "../src/core/rng.js";
import { Difficulty } from "../src/engine/difficulty.js";
import { Spawner } from "../src/systems/spawner.js";
import { GAME, SPAWN } from "../src/core/constants.js";
import { ObstaclePair } from "../src/engine/entities/obstaclePair.js";
const cloudEdge = o => Math.max(...o.getRects().top.bands.map(b => b.y + b.h));
const roofEdge = o => Math.min(...o.getRects().bottom.bands.map(b => b.y));
const spawns = (seed, design) => {
  const s = new Spawner(new RNG(seed), new Difficulty(), design);
  for (let i = 0; i < 40; i++) s.spawnOne();
  return s.active;
};
test("seeded designs reproduce obstacle profiles and moving collision", () => {
  const record = seed => spawns(seed).map(o => {
    o.update(0.5);
    return [o.topH, o.gap, o.cloudMotion, o.cloudOffsetY, roofEdge(o), o.getRects()];
  });
  assert.deepEqual(record(101), record(101));
  assert.notDeepEqual(record(101), record(102));
});
test("opening and towers are stationary; normal weather and rooftop heights vary", () => {
  const all = spawns(101);
  assert.ok(all.slice(0, SPAWN.OPENING_OBSTACLES).every(o => o.cloudMotion === "still"));
  assert.ok(all.filter(o => o.tower).every(o => o.cloudMotion === "still" && o.getVisualBounds().top === null));
  const normal = all.filter(o => !o.tower);
  assert.ok(new Set(normal.map(o => o.cloudMotion)).size >= 2);
  assert.ok(Math.max(...normal.map(roofEdge)) - Math.min(...normal.map(roofEdge)) >= 50);
});
test("cloud collision and visual offset agree; roof remains fixed", () => {
  for (const seed of [1, 7, 42, 101, 999]) {
    for (const o of spawns(seed, { minShiftFraction: 0.75, cloudTravel: 48 }).filter(o => !o.tower)) {
      const startCloud = cloudEdge(o), roof = roofEdge(o);
      const clearance = roof - startCloud;
      for (let i = 0; i < 120; i++) {
        o.update(GAME.FIXED_DT);
        const offset = o.getVisualBounds().top.motionY;
        assert.ok(offset >= -28.001 && offset <= 48.001);
        assert.ok(Math.abs(cloudEdge(o) - startCloud - offset) < 0.001);
        assert.equal(roofEdge(o), roof);
        assert.ok(roof - cloudEdge(o) >= Math.min(120, clearance) - 0.001);
      }
    }
  }
});
test("reused obstacle resets cloud movement", () => {
  const o = new ObstaclePair();
  const config = { x: 520, topH: 200, gap: 260, speed: 245, sequenceId: 5 };
  o.spawn({ ...config, cloudMotion: "oscillate" });
  o.update(1.8);
  assert.ok(o.cloudOffsetY < 0);
  o.despawn();
  o.spawn(config);
  o.update(0.7);
  assert.equal(o.cloudOffsetY, 0);
  assert.equal(o.cloudMotion, "still");
});
