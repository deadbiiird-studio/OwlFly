import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { GAME, OBSTACLE, OWL, SPAWN } from "../src/core/constants.js";
import { Difficulty } from "../src/engine/difficulty.js";
import { RNG } from "../src/core/rng.js";
import { Spawner } from "../src/systems/spawner.js";
import { Owl } from "../src/engine/entities/owl.js";
import { ObstaclePair, getUfoEncounter, ufoBeamContains } from "../src/engine/entities/obstaclePair.js";
import { circleAabbIntersect } from "../src/engine/collision.js";
import { roundImpactAt, ROUND_REVEAL_SECONDS, ufoCaptureAt, UFO_PULL_SECONDS, UFO_TRANSIT_SECONDS, UFO_RELEASE_SECONDS, UFO_DEPART_SECONDS } from "../src/engine/countdown.js";

const dt = GAME.FIXED_DT;
const makeTower = (height=290, speed=245) => {
  const o = new ObstaclePair();
  o.spawn({ x: 520, topH: 200, gap: 245, speed, towerHeight: height, sequenceId: 16 });
  return o;
};
const atOwl = o => { o.x = OWL.X - OBSTACLE.WIDTH / 2; o.cloudAge = 0; };

test("every actual cloudless tower owns a UFO and ordinary cloud pairs do not", () => {
  const s = new Spawner(new RNG(101), new Difficulty());
  for (let i=0; i<60; i++) s.spawnOne();
  assert.ok(s.active.some(o => o.tower));
  for (const o of s.active) assert.equal(Boolean(getUfoEncounter(o)), !o.getVisualBounds().top);
  const o = makeTower(); o.despawn();
  assert.equal(getUfoEncounter(o), null);
  o.spawn({ x: 520, topH: 200, gap: 245, speed: 245 });
  assert.equal(getUfoEncounter(o), null);
});

test("warning precedes the active cone, which captures only inside its visible bounds", () => {
  const o = makeTower();
  assert.equal(getUfoEncounter(o).phase, "patrol");
  o.x = OWL.X + o.speed * 0.8 - OBSTACLE.WIDTH/2;
  const warning = getUfoEncounter(o);
  assert.equal(warning.phase, "warning");
  assert.equal(ufoBeamContains({cx:warning.x,cy:warning.top+20}, warning), false);
  atOwl(o);
  const beam = getUfoEncounter(o, 100);
  assert.equal(beam.phase, "beam");
  assert.equal(ufoBeamContains({cx:beam.x, cy:beam.top+20}, beam), true);
  assert.equal(ufoBeamContains({cx:beam.x+beam.farHalf, cy:beam.top+2}, beam), false);
  assert.equal(ufoBeamContains({cx:beam.x, cy:beam.bottom+1}, beam), false);
  o.passed = true;
  assert.equal(getUfoEncounter(o).phase, "patrol");
});

test("safe route below the cone remains open at all current tower heights and maximum score", () => {
  for (const height of SPAWN.TOWER_HEIGHTS) {
    const o = makeTower(height, OBSTACLE.SPEED_MAX);
    atOwl(o);
    const early = getUfoEncounter(o, 0), late = getUfoEncounter(o, 100);
    assert.ok(late.bottom >= early.bottom && late.farHalf > early.farHalf);
    const {bottom} = o.getRects();
    const roof = Math.min(...bottom.bands.map(b=>b.y));
    assert.ok(roof - late.bottom >= 128 - 0.01);
    const c = {cx:OWL.X, cy:(late.bottom+roof)/2, r:OWL.RADIUS*OWL.HIT_RADIUS_SCALE};
    assert.equal(ufoBeamContains(c,late),false);
    assert.equal(circleAabbIntersect(c.cx,c.cy,c.r,bottom),false);
  }
});

test("capture moves the owl up, transports it hidden, returns to the exact spawn and departs", () => {
  const tower=makeTower(); atOwl(tower);
  const start=new Owl();
  const encounter=getUfoEncounter(tower);
  const c={encounter,fromX:OWL.X,fromY:210,startX:start.x,startY:start.y};
  const first=ufoCaptureAt(c,0), pull=ufoCaptureAt(c,0.25);
  assert.equal(first.owl.y,c.fromY);
  assert.ok(pull.owl.y<first.owl.y && pull.owl.scale<1);
  const travel=ufoCaptureAt(c,UFO_PULL_SECONDS+0.1);
  assert.equal(travel.owl,null);
  assert.equal(travel.reset,false);
  const t=UFO_PULL_SECONDS+UFO_TRANSIT_SECONDS;
  assert.equal(ufoCaptureAt(c,t).reset,true);
  const release=ufoCaptureAt(c,t+0.3);
  assert.ok(release.owl.y>encounter.top && release.owl.y<start.y);
  const complete=ufoCaptureAt(c,t+UFO_RELEASE_SECONDS+UFO_DEPART_SECONDS);
  assert.equal(complete.done,true);
  assert.deepEqual({x:complete.owl.x,y:complete.owl.y,scale:complete.owl.scale},{x:start.x,y:start.y,scale:1});
});

const source=readFileSync(new URL("../src/app/boot.js",import.meta.url),"utf8");
function harness(obstacle, y) {
  const owl=new Owl(); owl.y=y;
  const state={mode:"playing",paused:false,goTimer:0,invulnTimer:0,playPhase:"normal",capture:null};
  let ends=0,resets=0,hits=0,flaps=0,fresh=0,queued=false;
  const spawner={active:[obstacle],update(){}};
  const input={consumeJump(){const result=queued;queued=false;return result;},consumePause:()=>false,consumeFlap:()=>false,requireFreshPress(){fresh++;queued=false;}};
  const scoring={score:17,best:17,onCrash(){ends++},reset(){this.score=0;},onPassObstacle(){this.score++}};
  const context=vm.createContext({owl,state,foreground:true,needsResume:false,input,spawner,scoring,
    hardResetRun(){resets++;owl.reset();spawner.active.length=0;state.paused=false;},
    uiMenu:{hide(){}},uiOver:{hide(){}},uiHud:{show(){},setScore(){},setBest(){}},
    settings:{},runEarned:[],runUnlockedThemes:[],profileDirty:false,
    ROUND_REVEAL_SECONDS,roundImpactAt,ufoCaptureAt,Owl,GAME,getUfoEncounter,ufoBeamContains,circleAabbIntersect,
    applyMusicState(){},loop:{setPaused(){}},playSfx(name){if(name==="hit")hits++;if(name==="jump")flaps++;},
    handleProgress(){},difficulty:{update(){},spawnInterval:1},music:{setFlightInterval(){}},updatePhase(){}});
  vm.runInContext(source.slice(source.indexOf("  function beginReady("),source.indexOf("  let menuOptions"))+
    source.slice(source.indexOf("  function crash()"),source.indexOf("  function render()")),context);
  return {owl,state,scoring,step:context.step,tap(){queued=true;},counts(){return {ends,resets,hits,flaps,fresh}}};
}

test("actual game step ends a captured run once, resets once, ignores held input and waits for fresh tap", () => {
  const tower=makeTower();atOwl(tower);
  const h=harness(tower,190);
  h.step(dt);
  assert.equal(h.state.mode,"capture");
  assert.equal(h.counts().ends,1);
  assert.equal(h.scoring.score,17);
  for (let i=0;i<70;i++){h.tap();h.step(dt);}
  assert.equal(h.counts().resets,1);
  assert.equal(h.scoring.score,0);
  for (let i=0;i<40;i++)h.step(dt);
  assert.equal(h.state.mode,"ready");
  assert.equal(h.state.capture,null);
  assert.equal(h.state.roundFade,0);
  assert.equal(h.counts().ends,1);
  assert.equal(h.counts().resets,1);
  assert.equal(h.counts().hits,0);
  assert.equal(h.counts().flaps,0);
  h.tap();h.step(dt);
  assert.equal(h.state.mode,"playing");
  assert.equal(h.counts().flaps,1);
});

test("ordinary collision stays on the normal impact path; safe beam bypass stays playing", () => {
  const tower=makeTower(); atOwl(tower);
  const pass=harness(tower, 400);
  pass.step(dt);
  assert.equal(pass.state.mode,"playing");
  assert.equal(pass.counts().ends,0);
  const hit=harness(tower, 780);
  hit.step(dt);
  assert.equal(hit.state.mode,"crash");
  assert.equal(hit.counts().hits,1);
  assert.equal(hit.state.capture,null);
});

test("real fixed-step owl physics can fly under every maximum-score tower beam at both speed bounds", () => {
  for (const height of SPAWN.TOWER_HEIGHTS) for (const speed of [OBSTACLE.BASE_SPEED,OBSTACLE.SPEED_MAX]) {
    const tower=makeTower(height,speed);
    const owl=new Owl();
    const roof=Math.min(...tower.getRects().bottom.bands.map(b=>b.y));
    const flapLine=roof-OWL.RADIUS*OWL.HIT_RADIUS_SCALE-18;
    owl.y=flapLine;owl.flap();
    let beamSeen=false;
    for(let i=0;i<240 && tower.active;i++){
      if(owl.vy>0 && owl.y>=flapLine)owl.flap();
      owl.update(dt);tower.update(dt);
      const beam=getUfoEncounter(tower,100),c=owl.getCircle();
      beamSeen ||= beam?.phase==="beam";
      assert.equal(ufoBeamContains(c,beam),false,`beam at ${height}/${speed}, step ${i}`);
      assert.equal(circleAabbIntersect(c.cx,c.cy,c.r,tower.getRects().bottom),false,`roof at ${height}/${speed}, step ${i}`);
    }
    assert.equal(beamSeen,true);
    assert.equal(tower.active,false);
  }
});
