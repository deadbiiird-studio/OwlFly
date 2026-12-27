// Isolated, deterministic mechanics prototype. Does not alter Alpha gameplay or saves.
export const WIDTH = 480, HEIGHT = 800, FLOOR = 718, X = 116, RADIUS = 22;
export const TARGET = 5, METAL_SECONDS = 5, METAL_CHARGES = 3;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b-a)*t;
function overlapCircleRect(x,y,r,rect) {
  const px=clamp(x,rect.x,rect.x+rect.w), py=clamp(y,rect.top,FLOOR);
  return (x-px)**2+(y-py)**2 < r*r;
}
export const iceShape = o=>[[o.x,FLOOR],[o.x+8,o.top+58],[o.x+o.w*.38,o.top],[o.x+o.w*.74,o.top+39],[o.x+o.w,FLOOR]];
export function overlapIce(x,y,r,o){
  const points=iceShape(o);
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[j],[bx,by]=points[i];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
    const dx=bx-ax,dy=by-ay,u=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    if((x-(ax+u*dx))**2+(y-(ay+u*dy))**2<r*r)return true;
  }
  return inside;
}
function seeded(seed) {
  let s=seed>>>0||1;
  return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296;};
}
export const stormStrength = t => clamp((Math.sin((t-5)*0.53)-0.1)/0.9,0,1);
export function createRun(mode='arctic',seed=20261227) {
  if(!['arctic','city'].includes(mode)) throw new RangeError('Unknown mode');
  const run={mode,random:seeded(seed),t:0,distance:0,y:350,vy:0,held:false,score:0,status:'ready',
    objects:[],debris:[],nextSpawn:0,spawnIndex:0,metalTime:0,charges:0,storm:0,pickups:0,smashes:0,lastEvent:'',eventTime:0};
  if(mode==='arctic') {
    run.y=540;
    run.objects.push({type:'prey',x:365,y:661,visible:false,taken:false});
    run.nextSpawn=2.7;
  } else {
    run.objects.push({type:'core',x:345,y:340,taken:false});
    run.nextSpawn=1.6;
  }
  return run;
}
export function start(run) {
  if(run.status==='ready') run.status='playing';
}
export function press(run) {
  if(run.status==='ready') start(run);
  if(run.status!=='playing') return;
  run.held=true;
  if(run.mode==='city') run.vy=run.metalTime>0?-280:-305;
}
export function release(run){run.held=false;}
export function collectCore(run){
  run.metalTime=METAL_SECONDS;run.charges=METAL_CHARGES;run.pickups++;
  run.lastEvent='METAL OWL';run.eventTime=1.1;
}
export function smashRoof(run,b){
  if(run.mode!=='city'||run.metalTime<=0||run.charges<=0||b.smashed||
      run.y+RADIUS>b.top+72) return false;
  const old=b.top, cut=Math.min(80,FLOOR-b.top-30);
  if(cut<34)return false;
  b.originalTop=old;b.top+=cut;b.smashed=true;run.charges--;run.smashes++;run.score++;
  run.lastEvent='ROOFTOP SMASH +1';run.eventTime=.85;
  for(let i=0;i<12;i++){
    run.debris.push({x:b.x+run.random()*b.w,y:old+run.random()*cut,
      vx:-70-run.random()*100,vy:-70-run.random()*110,size:5+run.random()*12,life:1.1});
  }
  if(run.charges===0)run.metalTime=0;
  return true;
}
function spawn(run) {
  const i=run.spawnIndex++,r=run.random;
  if(run.mode==='arctic') {
    // Separate lemming and ice-spire passages, ensuring a route to each target.
    if(i%3===2)run.objects.push({type:'ice',x:WIDTH+44,w:75+r()*45,top:495+r()*78});
    else run.objects.push({type:'prey',x:WIDTH+26,y:654+r()*19,visible:false,taken:false});
    run.nextSpawn+=2.1+r()*.35;
  }else{
    const roof=388+r()*105;
    if(i%4===3)run.objects.push({type:'core',x:WIDTH+20,y:roof-58,taken:false});
    else run.objects.push({type:'building',x:WIDTH+30,w:100+r()*29,top:roof,smashed:false,scored:false,variant:i%3});
    run.nextSpawn+=1.85;
  }
}
function finish(run,status,message){run.status=status;run.held=false;run.lastEvent=message;run.eventTime=0;}
export function step(run,seconds) {
  if(run.status!=='playing') return;
  const dt=clamp(seconds,0,1/30);
  run.t+=dt;run.eventTime=Math.max(0,run.eventTime-dt);
  run.metalTime=Math.max(0,run.metalTime-dt);
  if(run.metalTime===0)run.charges=0;
  const arctic=run.mode==='arctic';
  const speed=arctic?148:186;
  run.distance+=speed*dt;
  run.storm=arctic?stormStrength(run.t):0;
  if(arctic){
    // Hold: controlled glide/climb. Release: controlled dive.
    // The snowy owl experiences only 25% of the environmental gust.
    const rawGust=230*run.storm*Math.sin(run.t*5.7);
    const target=run.held?-118:180;
    run.vy=mix(run.vy,target,Math.min(1,dt*4.6))+rawGust*.25*dt;
  }else{
    run.vy=clamp(run.vy+655*dt,-340,480);
  }
  run.y+=run.vy*dt;
  if(run.y<RADIUS+30){run.y=RADIUS+30;run.vy=Math.max(0,run.vy);}
  while(run.t>=run.nextSpawn){spawn(run);}
  for(const d of run.debris){d.x+=d.vx*dt;d.y+=d.vy*dt;d.vy+=570*dt;d.life-=dt;}
  run.debris=run.debris.filter(d=>d.life>0&&d.y<FLOOR);
  for(const o of run.objects){
    o.x-=speed*dt;
    if(o.type==='prey'){
      o.visible=o.x<X+205;
      // The lemming emerges and hops briefly above the snow.
      if(o.visible&&!o.taken&&run.vy>0&&Math.hypot(o.x-X,o.y-run.y)<RADIUS+20){
        o.taken=true;run.score++;run.lastEvent='LEMMING +1';run.eventTime=.85;
        if(run.score>=TARGET){finish(run,'won','Hunt complete');return;}
      }
    }else if(o.type==='core'){
      if(!o.taken&&Math.hypot(o.x-X,o.y-run.y)<RADIUS+26){o.taken=true;collectCore(run);}
    }else if(o.type==='ice'||o.type==='building'){
      if(o.type==='ice'?overlapIce(X,run.y,RADIUS,o):overlapCircleRect(X,run.y,RADIUS,o)){
        if(o.type!=='building'||!smashRoof(run,o)){
          finish(run,'lost',o.type==='ice'?'Ice impact':'Building impact');return;
        }
        // Prevent collision with the new roof when the owl is still overlapping.
        if(overlapCircleRect(X,run.y,RADIUS,o)){
          run.y=o.top-RADIUS-1;run.vy=-100;
        }
      }
      if(o.type==='building'&&!o.scored&&o.x+o.w<X-RADIUS){
        o.scored=true;if(!o.smashed)run.score++;
      }
    }
  }
  if(run.y+RADIUS>=FLOOR){
    finish(run,'lost',arctic?'Snowbank impact':'Ground impact');return;
  }
  run.objects=run.objects.filter(o=>o.x+(o.w||30)>-70&&!o.taken);
}
