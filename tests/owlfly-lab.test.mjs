import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,press,release,start,step,collectCore,smashRoof,stormStrength,overlapIce,WIDTH,X,FLOOR,TARGET,METAL_SECONDS,METAL_CHARGES} from '../web/experiments/lab-engine.mjs';
const dt=1/120;
const city=()=>{const r=createRun('city');start(r);r.objects=[];r.nextSpawn=999;return r;};
test('prototype modes are independent, with distinct controls',()=>{
 const a=createRun('arctic'),c=createRun('city');
 start(a);press(a);step(a,.02);assert.ok(a.vy<0);release(a);
 for(let i=0;i<100;i++)step(a,dt);assert.ok(a.vy>0);
 press(c);assert.ok(c.vy<0);release(c);assert.ok(!c.held);
 assert.equal(a.metalTime,0);assert.equal(c.score,0);
});
test('energy core is collected only by proximity',()=>{
 const r=city();r.y=340;r.objects=[{type:'core',x:X+1,y:340,taken:false}];step(r,dt);
 assert.equal(r.pickups,1);assert.equal(r.charges,METAL_CHARGES);assert.ok(r.metalTime>METAL_SECONDS-.1);
 step(r,dt);assert.equal(r.pickups,1);
});
test('temporary armor removes only the roof; debris falls; no double award',()=>{
 const r=city();collectCore(r);const b={type:'building',x:X+12,w:100,top:410,smashed:false,scored:false};
 r.objects=[b];r.y=400;step(r,dt);assert.equal(b.smashed,true);assert.equal(b.top,490);assert.equal(b.originalTop,410);
 assert.equal(r.score,1);assert.equal(r.charges,2);assert.ok(r.debris.length===12);assert.equal(r.status,'playing');
 const y=r.debris[0].y;step(r,dt);assert.notEqual(r.debris[0].y,y);
 b.x=-200;step(r,dt);assert.equal(r.score,1);
 assert.equal(smashRoof(r,b),false);
});
test('deep side collision and unarmored roof collision remain fatal',()=>{
 for(const armor of [true,false]){
  const r=city();if(armor)collectCore(r);
  r.y=armor?510:405;r.objects=[{type:'building',x:X+5,w:100,top:410,smashed:false,scored:false}];step(r,dt);
  assert.equal(r.status,'lost');assert.equal(r.smashes,0);
 }
});
test('armor expires by time or third roof and is reset on new runs',()=>{
 const r=city();collectCore(r);r.y=200;
 for(let i=0;i<3;i++){let b={x:X,w:100,top:210,smashed:false};assert.equal(smashRoof(r,b),true);}
 assert.equal(r.metalTime,0);assert.equal(r.charges,0);assert.equal(smashRoof(r,{top:210,w:100,x:X}),false);
 collectCore(r);r.metalTime=.002;r.y=200;step(r,.01);assert.equal(r.metalTime,0);assert.equal(r.charges,0);
 assert.equal(createRun('city').pickups,0);
});
test('storm pulses and the hold/release response remains manageable',()=>{
 assert.ok(stormStrength(8)>stormStrength(1));
 const a=createRun('arctic');a.t=8;a.objects=[];a.nextSpawn=99;start(a);press(a);
 for(let i=0;i<120;i++)step(a,dt);
 assert.ok(a.vy<0&&a.vy>-180);assert.ok(a.storm>0);
});
test('lemmings require descent, ice and floor terminate an Arctic run',()=>{
 const a=createRun('arctic');start(a);a.y=650;a.vy=-100;a.objects=[{type:'prey',x:X+1,y:650,taken:false}];
 press(a);step(a,dt);assert.equal(a.score,0);
 release(a);a.vy=75;step(a,dt);assert.equal(a.score,1);
 a.objects=[{type:'ice',x:X-38,w:100,top:630}];step(a,dt);assert.equal(a.status,'lost');
 const b=createRun('arctic');start(b);b.objects=[];b.y=FLOOR-10;step(b,dt);assert.equal(b.status,'lost');
});
test('ice collision follows the drawn outline rather than an oversized rectangle',()=>{
 const o={x:100,w:100,top:500};
 assert.equal(overlapIce(102,502,5,o),false);
 assert.equal(overlapIce(138,500,5,o),true);
 assert.equal(overlapIce(145,680,5,o),true);
});
test('seeded real flight controller can complete the hunt through the storm',()=>{
 const a=createRun('arctic');start(a);
 for(let i=0;i<120*75&&a.status==='playing';i++){
  const prey=a.objects.filter(o=>o.type==='prey'&&!o.taken&&o.x>X-40).sort((a,b)=>a.x-b.x)[0];
  const ice=a.objects.some(o=>o.type==='ice'&&o.x<X+155&&o.x+o.w>X-24);
  const target=!ice&&prey&&prey.x<X+95?prey.y-7:ice?365:565;
  if(a.y>=target-14)press(a);else release(a);
  step(a,dt);
 }
 assert.equal(a.status,'won');assert.equal(a.score,TARGET);
});
test('city power is reachable by actual flap controls and can smash a rooftop',()=>{
 const c=createRun('city');start(c);
 for(let i=0;i<120*20&&c.status==='playing'&&c.smashes<1;i++){
  const core=c.objects.filter(o=>o.type==='core'&&!o.taken&&o.x>X-30).sort((a,b)=>a.x-b.x)[0];
  const b=c.objects.filter(o=>o.type==='building'&&o.x+o.w>X-22).sort((a,b)=>a.x-b.x)[0];
  const target=core&&core.x<X+170?core.y:c.metalTime>0&&b&&b.x<X+180?b.top-8:b?b.top-90:340;
  if(c.y>target&&c.vy>0)press(c);
  step(c,dt);
 }
 assert.ok(c.pickups>=1);assert.ok(c.smashes>=1);assert.equal(c.status,'playing');
});
