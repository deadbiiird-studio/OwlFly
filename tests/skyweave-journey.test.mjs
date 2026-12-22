import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JOURNEY_ROUTES, getRoutePickupTotal, validateJourneyRoutes } from "../src/core/journeyRoutes.js";
import { SKYWEAVE_CLASSES, skyweaveDescriptor } from "../src/core/skyweave.js";
import { SkyweaveObstacle } from "../src/systems/skyweaveObstacle.js";
import { JourneyDirector } from "../src/systems/journey.js";
import { circleAabbIntersect } from "../src/engine/collision.js";
import { getJourneyCityRecords, recordJourneyCompletion, loadJourneyProgress } from "../src/core/journeyProgress.js";
import { OWLFLY_SUPPORT_HTML } from "../src/core/supportResources.js";

function create(tuple,x=0) {
  const [atM,topH,gap,id]=tuple;
  return new SkyweaveObstacle({topH,gap,formation:skyweaveDescriptor(tuple),atM,id,speed:245,x});
}
test("five authored size classes produce increasing actual image sizes and shared geometry",()=>{
  const objects=SKYWEAVE_CLASSES.map((_,i)=>create([8,180,220,100+i,1,i,1,i,null]));
  for(let i=1;i<objects.length;i++){
    assert.ok(objects[i].building.h>objects[i-1].building.h);
    assert.ok(objects[i].clouds[0].h>objects[i-1].clouds[0].h);
  }
  for(const obj of objects){
    const geometry=obj.getSkyweaveGeometry(),rects=obj.getRects();
    assert.ok(rects.top.bands.every(r=>r.y>0&&r.h>0));
    for(const band of rects.top.bands){
      assert.ok(geometry.clouds.some(b=>band.x>=b.x&&band.x+band.w<=b.x+b.w+1e-6&&band.y>=b.y&&band.y+band.h<=b.y+b.h+1e-6));
    }
    const old=obj.getRects();obj.x+=41;
    assert.ok(obj.getRects().top.bands.every((b,i)=>Math.abs(b.x-old.top.bands[i].x-41)<1e-8));
  }
});
test("every pickup stays in the authored safe envelope through a full oscillation",()=>{
  for(const route of JOURNEY_ROUTES)for(const tuple of route.encounters){
    if(tuple.length===4)continue;
    const o=create(tuple),total=getRoutePickupTotal(route);
    assert.ok(o.safeBottom-o.safeTop>=150,`clearance ${tuple[3]}`);
    assert.ok(o.formation.drift===null||total>0);
    for(let units=0;units<600;units+=5){
      const p=o.pickupAt(units);
      if(o.formation.drift===null){assert.equal(p,null);continue;}
      assert.ok(p,`missing pickup ${tuple[3]}`);
      const r=o.getRects();
      for(const band of [r.top,r.bottom])assert.equal(circleAabbIntersect(p.x,p.y,24,band),false);
      assert.ok(p.y-24>o.safeTop&&p.y+24<o.safeBottom);
    }
  }
});
test("drift counts once, misses do not block, crash/retry and pause preserve attempt rules",()=>{
  const route=JOURNEY_ROUTES[2],d=new JourneyDirector(route);
  d.start();d.advance(29*20/245+.01);
  const p=d.pickups[0];assert.ok(p);
  const circle={cx:p.x,cy:p.y,r:14.4};
  assert.ok(d.checkEncounters(circle));assert.equal(d.collectPickups(circle),1);assert.equal(d.collectPickups(circle),0);
  const distance=d.distanceM;d.advance(0);assert.equal(d.distanceM,distance);
  d.crash();assert.equal(d.collectPickups(circle),0);
  d.reset();assert.equal(d.collected.size,0);assert.equal(d.pickups.length,0);
});
test("invalid route IDs, sizes, spacing and arrival are rejected before flight",()=>{
  assert.equal(validateJourneyRoutes(),true);
  const route=JOURNEY_ROUTES[2];
  const corrupt={...route,encounters:route.encounters.map((t,i)=>i===0?[...t.slice(0,5),9,...t.slice(6)]:t)};
  assert.throws(()=>validateJourneyRoutes([corrupt]),/Invalid SkyWeave/);
  assert.throws(()=>validateJourneyRoutes([{...route,distanceM:route.encounters.at(-1)[0]+10}]),/arrival/);
  assert.throws(()=>validateJourneyRoutes([route,route]));
});
test("old progression migrates, optional best never drops, city stamps derive from completion",()=>{
  let raw=JSON.stringify({version:1,completed:[{stageId:"first-light",routeVersion:1,completed:true}]});
  const store={getItem:()=>raw,setItem:(k,v)=>{raw=v;}};
  let progress=loadJourneyProgress(store);
  assert.equal(progress.completed.length,1);
  const receipt=(r,drift=0)=>({stageId:r.id,routeVersion:r.version,distanceM:r.distanceM,encountersCleared:r.encounters.length,completed:true,drift});
  for(const route of JOURNEY_ROUTES.slice(1,5)){
    const result=recordJourneyCompletion(progress,receipt(route,getRoutePickupTotal(route)),store);
    assert.equal(result.accepted,true);progress=result.progress;
  }
  const records=getJourneyCityRecords(progress);
  assert.deepEqual(records.map(r=>[r.complete,r.total,r.stamped,r.unlocked]),[[5,5,true,true],[0,3,false,true]]);
  const route=JOURNEY_ROUTES[2],best=progress.completed[2].bestDrift;
  progress=recordJourneyCompletion(progress,receipt(route,0),store).progress;
  assert.equal(progress.completed[2].bestDrift,best);
  assert.equal(recordJourneyCompletion(progress,receipt(route,999),store).accepted,false);
});
test("support is the same bundled, ungated information on the website and game",()=>{
  assert.ok(fs.readFileSync("web/support.html","utf8").includes(OWLFLY_SUPPORT_HTML));
  assert.match(OWLFLY_SUPPORT_HTML,/No account, score, location permission/);
});
