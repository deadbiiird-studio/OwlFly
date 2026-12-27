// Reproducible isolated-encounter evaluation using the real spawner, owl,
// collision profiles and shared cone. Not a substitute for human playtesting.
import { GAME, OWL, SPAWN } from "../../src/core/constants.js";
import { RNG } from "../../src/core/rng.js";
import { Difficulty } from "../../src/engine/difficulty.js";
import { Owl } from "../../src/engine/entities/owl.js";
import { UFO_PATROL, getUfoEncounter, ufoBeamContains } from "../../src/engine/entities/obstaclePair.js";
import { circleAabbIntersect } from "../../src/engine/collision.js";
import { Spawner } from "../../src/systems/spawner.js";

const dt = GAME.FIXED_DT;
const seeds = 200;
const seedStart = Number(process.argv[2] ?? 1000);
const candidates = [
  { name:"gentle", duration:2.8, warning:.7, pulseSeconds:1.4, minBottom:155, maxBottom:255, farHalf:32 },
  { name:"mistimed", duration:2.8, warning:.65, pulseSeconds:1.1, minBottom:185, maxBottom:310, farHalf:42 },
  { name:"timed_125", duration:2.8, warning:.65, pulseSeconds:1.25, minBottom:175, maxBottom:290, farHalf:40 },
  { name:"timed_135", duration:2.8, warning:.65, pulseSeconds:1.35, minBottom:175, maxBottom:290, farHalf:40 },
  { name:"timed_145", duration:2.8, warning:.65, pulseSeconds:1.45, minBottom:175, maxBottom:290, farHalf:40 },
  { name:"faster", duration:2.6, warning:.60, pulseSeconds:1.35, minBottom:175, maxBottom:290, farHalf:38 },
  { name:"slow_30", duration:3.0, warning:.78, pulseSeconds:1.5, minBottom:145, maxBottom:245, farHalf:32 },
  { name:"slow_32", duration:3.2, warning:.85, pulseSeconds:1.5, minBottom:145, maxBottom:245, farHalf:32 },
  { name:"slow_34", duration:3.4, warning:.90, pulseSeconds:1.6, minBottom:150, maxBottom:260, farHalf:36 },
  { name:"mid_reach", duration:2.8, warning:.78, pulseSeconds:1.3, minBottom:145, maxBottom:215, farHalf:34 },
  { name:"prior_alpha", duration:3.0, warning:.81, pulseSeconds:1.35, minBottom:145, maxBottom:215, farHalf:34 },
  { name:"alpha_69", duration:3.0, warning:.81, pulseSeconds:1.35, minBottom:160, maxBottom:230, farHalf:34 },
  { name:"reach_8", ...UFO_PATROL, minBottom:168, maxBottom:238 },
  { name:"reach_12", ...UFO_PATROL, minBottom:172, maxBottom:242 },
  { name:"reach_16", ...UFO_PATROL, minBottom:176, maxBottom:246 },
  { name:"selected", ...UFO_PATROL },
  { name:"short_reach", duration:2.8, warning:.74, pulseSeconds:1.3, minBottom:135, maxBottom:180, farHalf:32 },
  { name:"intense", duration:2.4, warning:.42, pulseSeconds:1.3, minBottom:205, maxBottom:340, farHalf:50 },
];
const cohorts = ["unaware", "delayed", "responsive"];
const counts = () => ({clear:0, capture:0, obstacle:0});

// Avalanche adjacent trial indices before seeding xorshift, avoiding a
// clustered first sample (and misleading altitude/latency distributions).
function mixSeed(n) {
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return (n ^ (n >>> 15)) >>> 0 || 1;
}
function makeTrial(seed, formation) {
  const difficulty = new Difficulty();
  const spawner = new Spawner(new RNG(mixSeed(seed + formation * 7919)), difficulty);
  const start = SPAWN.TOWER_FIRST_SPAWN + 2 + formation * SPAWN.TOWER_REPEAT_INTERVAL;
  while (spawner._spawnCount < start) {
    difficulty.update(dt);
    spawner.update(dt);
  }
  return {difficulty, spawner};
}

function safeRoof(spawner) {
  return Math.min(GAME.BASE_HEIGHT, ...spawner.active
    .filter(o=>o.active && o.tower).map(o=>o.tower.roofY));
}

function runTrial(seed, formation, cohort, tuning) {
  const {difficulty, spawner}=makeTrial(seed,formation);
  const rng=new RNG(mixSeed(seed ^ 0xa897e531 ^ (formation * 7919)));
  const owl=new Owl();
  const roof=safeRoof(spawner);
  owl.y=rng.range(125,roof-42);
  owl.vy=rng.range(-110,110);
  const originalTarget=owl.y+24;
  const delay=cohort==="responsive" ? rng.range(.16,.30) :
    cohort==="delayed" ? rng.range(.36,.56) : Infinity;
  const awarenessTime=tuning.duration*54/(GAME.BASE_WIDTH+108)+delay;
  for(let age=0;age<tuning.duration;age+=dt){
    const currentRoof=safeRoof(spawner);
    const target=age>=awarenessTime
      ? currentRoof-35
      : Math.min(originalTarget,currentRoof-35);
    if(owl.y>target && owl.vy>0)owl.flap();
    owl.update(dt);
    difficulty.update(dt);
    spawner.update(dt);
    const c=owl.getCircle();
    if(c.cy-c.r<0){owl.y=c.r+2;owl.vy=Math.max(0,owl.vy*.25);continue;}
    if(c.cy+c.r>GAME.BASE_HEIGHT)return "obstacle";
    if(spawner.active.some(o=>{const {top,bottom}=o.getRects();return circleAabbIntersect(c.cx,c.cy,c.r,top)||circleAabbIntersect(c.cx,c.cy,c.r,bottom);}))return "obstacle";
    const beam=getUfoEncounter(spawner,tuning);
    if(ufoBeamContains(c,beam))return "capture";
    // The encounter has passed the owl and can no longer capture it.
    if(beam && beam.x>OWL.X+tuning.farHalf)return "clear";
  }
  return "clear";
}

for(const tuning of candidates.filter(c=>!process.argv[3]||c.name===process.argv[3])){
  const results=Object.fromEntries(cohorts.map(c=>[c,counts()]));
  const byFormation=Object.fromEntries([0,2].map(f=>[f,Object.fromEntries(cohorts.map(c=>[c,counts()]))]));
  for(const cohort of cohorts)for(const formation of [0,2])for(let i=0;i<seeds;i++){
    const result=runTrial(seedStart+i,formation,cohort,tuning);
    results[cohort][result]++;
    byFormation[formation][cohort][result]++;
  }
  console.log(JSON.stringify({candidate:tuning.name,tuning,results,byFormation}));
}
