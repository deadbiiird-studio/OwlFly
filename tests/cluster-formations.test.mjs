import test from "node:test";
import assert from "node:assert/strict";
import { SPAWN, GAME, OWL } from "../src/core/constants.js";
import { RNG } from "../src/core/rng.js";
import { Difficulty } from "../src/engine/difficulty.js";
import { Spawner, clusterRole } from "../src/systems/spawner.js";

test("opening pairs are close, recovery is longer, and easy/tower sequences are excluded", () => {
  const difficulty = new Difficulty();
  const s = new Spawner(new RNG(42), difficulty);
  const base = difficulty.spawnInterval;
  assert.equal(s._nextInterval(), base);
  s.spawnOne();
  assert.equal(s.active.at(-1).clusterRole, "leader");
  assert.equal(s._nextInterval(), base * SPAWN.CLUSTER_CLOSE_FACTOR);
  s.spawnOne();
  assert.equal(s.active.at(-1).clusterRole, "follower");
  assert.equal(s._nextInterval(), base * SPAWN.CLUSTER_RECOVERY_FACTOR);
  assert.equal(s.active.at(-1).speed, s.active.at(-2).speed);
  assert.ok(s.active[1].getGapCenterY() > s.active[0].getGapCenterY());
  for (let n=3; n<=6; n++) s.spawnOne();
  assert.equal(s.active[4].clusterRole, "leader");
  assert.equal(s.active[5].clusterRole, "follower");
  assert.ok(s.active[5].getGapCenterY() < s.active[4].getGapCenterY());
  for (let n=SPAWN.TOWER_FIRST_SPAWN; n<SPAWN.TOWER_FIRST_SPAWN+SPAWN.TOWER_HEIGHTS.length; n++) {
    assert.equal(clusterRole(n), null);
  }
  for(let n=SPAWN.EASY_INJECTION_EVERY; n<SPAWN.EASY_INJECTION_EVERY+SPAWN.EASY_INJECTION_COUNT; n++){
    assert.equal(clusterRole(n),null);
  }
  s.reset();
  assert.equal(s._nextInterval(),base);
  s.spawnOne(); assert.equal(s.active.at(-1).clusterRole,"leader");
});

test("cluster geometry keeps a common visible safe lane, with a matched-speed stagger", () => {
  let pairs=0, minLane=Infinity;
  for(let seed=1000; seed<1128; seed++){
    const d = new Difficulty();
    const s = new Spawner(new RNG(seed),d);
    while(d.time<45){
      d.update(GAME.FIXED_DT);
      const old=s._spawnCount;
      s.update(GAME.FIXED_DT);
      if(s._spawnCount===old || s.active.at(-1)?.clusterRole!=="follower")continue;
      const [a,b]=s.active.slice(-2);
      assert.equal(a.clusterRole,"leader");
      assert.equal(b.speed,a.speed);
      assert.equal(a.cloudMotion,"still");
      assert.equal(b.cloudMotion,"still");
      const distance=b.x-a.x;
      assert.ok(distance>0 && distance/a.speed <= d.spawnInterval*SPAWN.CLUSTER_CLOSE_FACTOR + GAME.FIXED_DT*2);
      const shift=Math.abs(b.getGapCenterY()-a.getGapCenterY());
      assert.ok(shift>=45 && shift<=SPAWN.MAX_CENTER_SHIFT_PX+1);
      const bands=[a,b].map(o=>o.getRects());
      const cloudEdge=Math.max(...bands.flatMap(o=>o.top.bands.map(r=>r.y+r.h)));
      const roofEdge=Math.min(...bands.flatMap(o=>o.bottom.bands.map(r=>r.y)));
      // Common corridor even when broad sprite collision bands overlap horizontally.
      const lane=roofEdge-cloudEdge;
      assert.ok(lane>=120, `seed=${seed}, pair=${s._spawnCount}, lane=${lane}`);
      assert.ok(lane>2*OWL.RADIUS);
      minLane=Math.min(minLane,lane);pairs++;
    }
  }
  assert.ok(pairs>=256);
  console.log(`Cluster sample: ${pairs} matched pairs, minimum common lane ${minLane.toFixed(1)} px`);
});

test("cadence-only mode can be used as a comparison without clustered pairs", () => {
  const d = new Difficulty();
  const s = new Spawner(new RNG(42), d, {clusterPairs:false});
  s.spawnOne();
  assert.equal(s.active.at(-1).clusterRole,null);
  assert.equal(s._nextInterval(),d.spawnInterval);
});
