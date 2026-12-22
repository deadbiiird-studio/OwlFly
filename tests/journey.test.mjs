import test from "node:test";
import assert from "node:assert/strict";
import { GAME, OBSTACLE, OWL } from "../src/core/constants.js";
import { JOURNEY_ROUTES } from "../src/core/journeyRoutes.js";
import { JOURNEY_STORAGE_KEY, getJourneyStages, loadJourneyProgress, recordJourneyCompletion } from "../src/core/journeyProgress.js";
import { JourneyDirector } from "../src/systems/journey.js";
import { Owl } from "../src/engine/entities/owl.js";

function storageFixture() {
  const data = new Map([["owlfly_highscore_v1", "42"], ["owlfly_settings_v1", '{"muted":true}']]);
  return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v) };
}
function fly(route, threshold = 385, collect = false) {
  const director = new JourneyDirector(route);
  const owl = new Owl();
  director.start();
  owl.flap();
  for (let step = 0; step < 2000; step++) {
    const upcoming=director.active.filter(o=>o.formation&&!o.passed&&o.x>owl.x-110).sort((a,b)=>a.x-b.x)[0];
    const target=upcoming?Math.max(365,Math.min(530,(upcoming.safeTop+upcoming.safeBottom)/2+45+threshold-385)):threshold;
    if (owl.y > target && owl.vy > 0) owl.flap();
    owl.update(GAME.FIXED_DT);
    director.advance(GAME.FIXED_DT);
    const circle = owl.getCircle();
    assert.ok(circle.cy - circle.r >= 0 && circle.cy + circle.r <= GAME.BASE_HEIGHT);
    assert.ok(director.checkEncounters(circle), `collision at ${director.distanceM} m in ${route.id}`);
    if(collect) director.collectPickups(circle);
    const receipt = director.finishIfReady();
    if (receipt) return { receipt, director };
  }
  assert.fail("route never arrived");
}

test("route definitions are finite, ordered, authored and include a clear run-out", () => {
  assert.equal(new Set(JOURNEY_ROUTES.map(r => r.id)).size, JOURNEY_ROUTES.length);
  for (const route of JOURNEY_ROUTES) {
    assert.ok(route.distanceM > 0 && route.speed <= OBSTACLE.SPEED_MAX);
    assert.ok(route.encounters[0][0] >= 8);
    assert.ok(route.distanceM - route.encounters.at(-1)[0] >= 38);
    assert.equal(new Set(route.encounters.map(e => e[3])).size, route.encounters.length);
    route.encounters.forEach(([at,top,gap,id], i) => {
      if (i) assert.ok(at - route.encounters[i-1][0] >= 20);
      assert.ok(top >= OBSTACLE.MIN_TOP && top + gap <= GAME.BASE_HEIGHT - OBSTACLE.MIN_BOTTOM);
      assert.ok(gap >= OBSTACLE.MIN_GAP && gap <= OBSTACLE.MAX_GAP && Number.isInteger(id));
    });
  }
});

test("all complete routes have feasible flight paths with real owl physics and sprite collision bands", () => {
  for (const route of JOURNEY_ROUTES) {
    for (const threshold of route.encounters[0].length===4?[360,370,380,390,400,410]:[365,375,385,395,405]) {
      const {receipt, director} = fly(route, threshold);
      assert.equal(receipt.encountersCleared, route.encounters.length);
      assert.equal(receipt.distanceM, route.distanceM);
      assert.equal(director.arrivalVisible, true);
      assert.equal(director.arrivalX, OWL.X);
      assert.equal(director.finishIfReady(), null, "one receipt per attempt");
      director.advance(1);
      assert.equal(director.distanceM, route.distanceM);
    }
  }
});

test("ready is stationary; retry resets distance, cleared encounters and deterministic layout", () => {
  const route = JOURNEY_ROUTES[0];
  const d = new JourneyDirector(route);
  d.advance(100);
  assert.equal(d.distanceM, 0);
  assert.equal(d.active.length, 0);
  d.start();
  d.advance(1);
  const initial = d.active[0].getRects();
  d.crash();
  d.advance(100);
  assert.equal(d.finishIfReady(), null);
  d.reset();
  assert.equal(d.status, "ready");
  assert.equal(d.distanceM, 0);
  assert.equal(d.cleared.size, 0);
  d.start();
  d.advance(1);
  assert.deepEqual(d.active[0].getRects(), initial);
});

test("arrival requires full band clears; a collision at the finish prevents a receipt", () => {
  const d = new JourneyDirector(JOURNEY_ROUTES[0]);
  d.start();
  d.advance(100);
  assert.equal(d.finishIfReady(), null, "distance alone is insufficient");
  const o = d.active.at(-1);
  o.x = OWL.X;
  const b = o.getRects().bottom.bands[0];
  assert.equal(d.checkEncounters({ cx: b.x + b.w/2, cy: b.y+5, r: 14.4 }), false);
  assert.equal(d.status, "crashed");
  assert.equal(d.finishIfReady(), null);
});

test("stage completion alone unlocks the next route, persists, and does not mutate endless data", () => {
  const storage = storageFixture();
  const initial = loadJourneyProgress(storage);
  assert.deepEqual(getJourneyStages(initial).map(x => x.unlocked), [true,...Array(JOURNEY_ROUTES.length-1).fill(false)]);
  const first = fly(JOURNEY_ROUTES[0]).receipt;
  const second = fly(JOURNEY_ROUTES[1]).receipt;
  assert.equal(recordJourneyCompletion(initial, second, storage).accepted, false);
  assert.equal(recordJourneyCompletion(initial, {...first, encountersCleared:0}, storage).accepted, false);
  const complete = recordJourneyCompletion(initial, first, storage);
  assert.equal(complete.saved, true);
  assert.deepEqual(getJourneyStages(loadJourneyProgress(storage)).map(x => x.unlocked), [true,true,...Array(JOURNEY_ROUTES.length-2).fill(false)]);
  const replay = recordJourneyCompletion(complete.progress, first, storage);
  assert.equal(replay.progress.completed.length, 1);
  assert.equal(recordJourneyCompletion(replay.progress, second, storage).progress.completed.length, 2);
  assert.equal(storage.getItem("owlfly_highscore_v1"), "42");
  assert.equal(storage.getItem("owlfly_settings_v1"), '{"muted":true}');
});

test("corrupt records and storage failures fail safely; an accepted completion survives in memory", () => {
  const storage = storageFixture();
  storage.setItem(JOURNEY_STORAGE_KEY, "{broken");
  assert.deepEqual(loadJourneyProgress(storage).completed, []);
  storage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify({version:1,completed:[{stageId:"rooftop-rhythm", routeVersion:1, completed:true}]}));
  assert.deepEqual(loadJourneyProgress(storage).completed, []);
  const denied = { getItem() { throw Error("denied"); }, setItem() { throw Error("denied"); } };
  const result = recordJourneyCompletion(loadJourneyProgress(denied), fly(JOURNEY_ROUTES[0]).receipt, denied);
  assert.equal(result.accepted,true);
  assert.equal(result.saved,false);
  assert.equal(getJourneyStages(result.progress)[1].unlocked,true);
});
