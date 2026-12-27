import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { GAME, OBSTACLE, OWL, SPAWN } from "../src/core/constants.js";
import { Difficulty } from "../src/engine/difficulty.js";
import { RNG } from "../src/core/rng.js";
import { Spawner } from "../src/systems/spawner.js";
import { Owl } from "../src/engine/entities/owl.js";
import { ObstaclePair, getUfoEncounter, ufoBeamContains, UFO_PATROL } from "../src/engine/entities/obstaclePair.js";
import { circleAabbIntersect } from "../src/engine/collision.js";
import { roundImpactAt, ROUND_REVEAL_SECONDS, ufoCaptureAt, UFO_PULL_SECONDS, UFO_TRANSIT_SECONDS, UFO_RELEASE_SECONDS, UFO_DEPART_SECONDS } from "../src/engine/countdown.js";

const dt = GAME.FIXED_DT;
const makeTower = (height=290, speed=245) => {
  const o = new ObstaclePair();
  o.spawn({ x: 520, topH: 200, gap: 245, speed, towerHeight: height, sequenceId: 16 });
  return o;
};
const atOwl = o => ({active:[o], ufoAge: (OWL.X + 54) / (GAME.BASE_WIDTH + 108) * UFO_PATROL.duration});

test("one left-to-right sweep per cloudless formation; reset cannot leave a ship behind", () => {
  const difficulty = new Difficulty();
  const s = new Spawner(new RNG(101), difficulty);
  let starts=0, seen=0, previous=null, previousAge=null;
  for (let i=0;i<60*90;i++) {
    difficulty.update(dt);
    s.update(dt);
    const ship = getUfoEncounter(s);
    if (ship) {
      seen++;
      assert.ok(s.active.some(o => o.tower));
      if (previousAge === null) {
        starts++;
        assert.equal(s._spawnCount, SPAWN.TOWER_FIRST_SPAWN + 2 + (starts-1)*SPAWN.TOWER_REPEAT_INTERVAL);
        assert.equal(ship.phase,"warning");
      } else {
        assert.ok(ship.x > previous.x);
      }
      previous=ship;
    }
    previousAge=s.ufoAge;
  }
  assert.ok(starts >= 3 && seen > 300);
  s.reset();
  assert.equal(s.ufoAge,null);
  assert.equal(getUfoEncounter(s),null);
});

test("100 seeded flights keep the visible ship clear of ordinary clouds", () => {
  let visibleFrames=0;
  for(let seed=1;seed<=100;seed++){
    const difficulty=new Difficulty();
    const spawner=new Spawner(new RNG(seed*104729),difficulty);
    for(let i=0;i<90/dt;i++){
      difficulty.update(dt);spawner.update(dt);
      const ship=getUfoEncounter(spawner);
      if(!ship||ship.x<0||ship.x>GAME.BASE_WIDTH)continue;
      visibleFrames++;
      assert.equal(spawner.active.some(o=>o.active&&!o.tower&&
        o.getRects().top.bands.some(b=>b.x<ship.x+54&&b.x+b.w>ship.x-54)),false);
    }
  }
  assert.ok(visibleFrames>50000);
});

test("warning precedes the active cone; capture requires center inside the visible bounds", () => {
  const o=makeTower();
  const at=atOwl(o);
  const warning=getUfoEncounter({...at,ufoAge:UFO_PATROL.warning/2});
  assert.equal(warning.phase,"warning");
  assert.equal(ufoBeamContains({cx:warning.x,cy:warning.top+20},warning),false);
  o.x=OWL.X-OBSTACLE.WIDTH/2;
  const beam=getUfoEncounter(at);
  assert.equal(beam.phase,"beam");
  assert.ok(Math.abs(beam.x-OWL.X)<1e-8);
  assert.equal(ufoBeamContains({cx:beam.x,cy:beam.top+10},beam),true);
  assert.equal(ufoBeamContains({cx:beam.x+beam.farHalf,cy:beam.top+2},beam),false);
  assert.equal(ufoBeamContains({cx:beam.x,cy:beam.bottom+1},beam),false);
  assert.equal(getUfoEncounter({...at,ufoAge:UFO_PATROL.duration*.9}).phase,"patrol");
  assert.equal(getUfoEncounter({...at,ufoAge:UFO_PATROL.duration}),null);
});

test("beam pulses but preserves the 128px safe route at all tower heights",()=>{
  for(const height of SPAWN.TOWER_HEIGHTS){
    const o=makeTower(height,OBSTACLE.SPEED_MAX);
    const at=atOwl(o);o.x=OWL.X-OBSTACLE.WIDTH/2;
    const {bottom}=o.getRects();
    const roof=Math.min(...bottom.bands.map(b=>b.y));
    for(let age=UFO_PATROL.warning;age<1.2;age+=dt){
      const beam=getUfoEncounter({...at,ufoAge:age});
      if (Math.abs(beam.x-OWL.X)>beam.farHalf) continue;
      assert.ok(roof-beam.bottom>=128-0.01);
      const c={cx:OWL.X,cy:(beam.bottom+roof)/2,r:OWL.RADIUS*OWL.HIT_RADIUS_SCALE};
      assert.equal(ufoBeamContains(c,beam),false);
      assert.equal(circleAabbIntersect(c.cx,c.cy,c.r,bottom),false);
    }
  }
  const a=getUfoEncounter({active:[],ufoAge:.75});
  const b=getUfoEncounter({active:[],ufoAge:1.1});
  assert.ok(a.bottom>b.bottom);
});

test("Alpha beam reaches 12px deeper than PR 69 throughout the pulse without changing its timing or width", () => {
  const previous = {...UFO_PATROL, minBottom:160, maxBottom:230};
  for (let age = 0; age < UFO_PATROL.duration; age += dt) {
    const spawner = {active:[], ufoAge:age};
    const before = getUfoEncounter(spawner, previous);
    const after = getUfoEncounter(spawner);
    assert.equal(after.phase, before.phase);
    assert.equal(after.x, before.x);
    assert.equal(after.farHalf, before.farHalf);
    assert.ok(Math.abs(after.bottom - before.bottom - 12) < 1e-8);
    if (after.phase === "beam") {
      const newlyReached = {cx:after.x,cy:before.bottom+6};
      assert.equal(ufoBeamContains(newlyReached,before),false);
      assert.equal(ufoBeamContains(newlyReached,after),true);
    }
  }
});

test("capture moves the owl up, transports it hidden, returns to the exact spawn and departs", () => {
  const tower=makeTower(); tower.x=OWL.X-OBSTACLE.WIDTH/2;
  const start=new Owl();
  const encounter=getUfoEncounter(atOwl(tower));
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
  const spawner={...atOwl(obstacle),update(){}};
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
  const tower=makeTower();tower.x=OWL.X-OBSTACLE.WIDTH/2;
  const h=harness(tower,160);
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
  const tower=makeTower(); tower.x=OWL.X-OBSTACLE.WIDTH/2;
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

test("real fixed-step owl physics can bypass the sweep across all tower heights and speeds", () => {
  for (const height of SPAWN.TOWER_HEIGHTS) for (const speed of [OBSTACLE.BASE_SPEED,OBSTACLE.SPEED_MAX]) {
    const tower=makeTower(height,speed);
    const owl=new Owl();
    const roof=Math.min(...tower.getRects().bottom.bands.map(b=>b.y));
    const flapLine=roof-OWL.RADIUS*OWL.HIT_RADIUS_SCALE-18;
    owl.y=flapLine;owl.flap();
    let beamSeen=false;
    for(let i=0;i<Math.ceil(UFO_PATROL.duration/dt);i++){
      if(owl.vy>0 && owl.y>=flapLine)owl.flap();
      owl.update(dt);tower.update(dt);
      const beam=getUfoEncounter({active:[tower],ufoAge:i*dt}),c=owl.getCircle();
      beamSeen ||= beam?.phase==="beam";
      // No capture or collision while a safe path is flown under the actual roof.
      assert.equal(ufoBeamContains(c,beam),false,`beam at ${height}/${speed}, step ${i}`);
      if(tower.active)assert.equal(circleAabbIntersect(c.cx,c.cy,c.r,tower.getRects().bottom),false,`roof at ${height}/${speed}, step ${i}`);
    }
    assert.equal(beamSeen,true);
  }
});
