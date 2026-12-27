import {WIDTH as W,HEIGHT as H,X,FLOOR,METAL_SECONDS,METAL_CHARGES,iceShape} from './lab-engine.mjs';
const hash=n=>{const a=Math.sin(n*31.783+7.97)*12578.23;return a-Math.floor(a);};
function fill(ctx,color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function path(ctx,points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function circle(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function poly(ctx,x,y,w,h,seed,color){const pts=[[x,FLOOR]];for(let i=0;i<=4;i++)pts.push([x+i*w/4,y+hash(seed+i)*h*.48]);pts.push([x+w,FLOOR]);path(ctx,pts,color);}
function text(ctx,label,x,y,size=13,color='#c9dded',align='left'){ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.fillText(label,x,y);}
export function paint(ctx,run,assets){
  const arctic=run.mode==='arctic', t=run.t, d=run.distance;
  const bg=ctx.createLinearGradient(0,0,0,H);
  if(arctic){bg.addColorStop(0,'#102944');bg.addColorStop(.44,'#46677c');bg.addColorStop(1,'#9cbed0');}
  else{bg.addColorStop(0,'#081322');bg.addColorStop(.55,'#36273d');bg.addColorStop(1,'#bc755d');}
  fill(ctx,bg,0,0,W,H);
  // Background landscape stays softer than the collidable foreground.
  for(let i=0;i<22;i++){let x=(i*47-d*.06)% (W+90);if(x<-40)x+=W+90;circle(ctx,x,35+hash(i)*205,hash(i+52)*1.6+.3,'#d8f2f9aa');}
  if(arctic){
    const aurora=ctx.createLinearGradient(0,0,W,120);aurora.addColorStop(0,'#78eadb00');aurora.addColorStop(.5,'#78eadb28');aurora.addColorStop(1,'#b3f3de00');
    ctx.strokeStyle=aurora;ctx.lineWidth=21;ctx.beginPath();ctx.moveTo(-20,136);ctx.bezierCurveTo(150,38,245,204,500,62);ctx.stroke();
    for(let i=-1;i<6;i++){let x=i*150-(d*.095%150);poly(ctx,x,355+hash(i)*125,170,140,i+12,'#52798e');poly(ctx,x-28,445+hash(i+8)*112,215,110,i+25,'#7ea2b6');}
    fill(ctx,'#d9eff4',0,FLOOR,W,H-FLOOR);fill(ctx,'#bddce8',0,FLOOR+14,W,20);
    for(let i=0;i<20;i++){let x=((i*55-d*.55)%(W+55)+W+55)%(W+55)-15;ctx.strokeStyle='#b6dbe7';ctx.beginPath();ctx.moveTo(x,FLOOR+22+hash(i)*51);ctx.lineTo(x+22,FLOOR+26+hash(i)*51);ctx.stroke();}
  }else{
    for(let i=-1;i<10;i++){const x=i*56-(d*.095%56), y=475+hash(i)*132;fill(ctx,'#3c4054',x,y,53,FLOOR-y);for(let j=0;j<4;j++)if(hash(i*10+j)>.42)fill(ctx,'#9c785c90',x+13+j%2*19,y+20+Math.floor(j/2)*39,6,11);}
    fill(ctx,'#1c2531',0,FLOOR,W,H-FLOOR);
  }
  for(const o of run.objects){
    if(o.type==='ice'){
      path(ctx,iceShape(o),'#4c88a4');
      path(ctx,[[o.x+8,o.top+58],[o.x+o.w*.38,o.top],[o.x+o.w*.48,FLOOR]],'#a7dce8');
    }else if(o.type==='prey'&&!o.taken){
      const ripple=o.visible?6+4*Math.sin(t*8):3;
      ctx.strokeStyle='#e3fcfa';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(o.x,FLOOR-3,16+ripple,5,0,0,Math.PI*2);ctx.stroke();
      if(o.visible){
        ctx.save();ctx.translate(o.x,o.y);ctx.fillStyle='#baa087';ctx.beginPath();ctx.ellipse(0,0,16,10,0,0,Math.PI*2);ctx.fill();circle(ctx,10,-7,4,'#dac0a8');circle(ctx,11,-2,2,'#18252e');ctx.restore();
      }else{circle(ctx,o.x,FLOOR-4,3,'#7293a0');}
    }else if(o.type==='building'){
      const img=assets.buildings[o.variant%assets.buildings.length];
      if(img?.complete&&img.naturalWidth){
        // Source alpha bounds keep the visible roof and the logical roof aligned.
        const [sx,sy,sw,sh]=[[35,54,143,260],[40,26,132,288],[38,8,137,306]][o.variant%3];
        const initialTop=o.originalTop??o.top;
        const cut=sh*(o.top-initialTop)/(FLOOR-initialTop);
        ctx.drawImage(img,sx,sy+cut,sw,sh-cut,o.x,o.top,o.w,FLOOR-o.top);
      }else{fill(ctx,'#444957',o.x,o.top,o.w,FLOOR-o.top);fill(ctx,'#7b849a',o.x,o.top,o.w,7);}
      if(o.smashed){
        path(ctx,[[o.x+o.w*.12,o.top+6],[o.x+o.w*.18,o.top-4],[o.x+o.w*.27,o.top+4],[o.x+o.w*.39,o.top-4],[o.x+o.w*.5,o.top+3],[o.x+o.w*.66,o.top-3],[o.x+o.w*.85,o.top+4],[o.x+o.w*.88,o.top+8],[o.x+o.w*.12,o.top+8]],'#73798c');
      }
    }else if(o.type==='core'&&!o.taken){
      const g=ctx.createRadialGradient(o.x,o.y,1,o.x,o.y,32);g.addColorStop(0,'#b9ffff');g.addColorStop(.45,'#15d9ec99');g.addColorStop(1,'#15d9ec00');circle(ctx,o.x,o.y,32,g);
      const r=14+Math.sin(t*7)*2;path(ctx,[[o.x,o.y-r],[o.x+r,o.y],[o.x,o.y+r],[o.x-r,o.y]],'#81f9ff');ctx.strokeStyle='#123341';ctx.strokeRect(o.x-6,o.y-6,12,12);
    }
  }
  for(const p of run.debris){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.y*.055);fill(ctx,'#a1a6ae',-p.size/2,-p.size/2,p.size,p.size);ctx.restore();}
  // Snow particles are light enough to leave the collision silhouette readable.
  if(arctic){for(let i=0;i<(run.storm>.3?69:34);i++){
    const x=((hash(i+66)*W-t*(22+run.storm*133))%W+W)%W;
    const y=(hash(i+21)*H+t*(22+run.storm*34))%H;circle(ctx,x,y,.7+hash(i+49)*2.1,'#e0f7ff'+(run.storm>.3?'99':'66'));
  }}
  // Existing OwlFly sprite is a temporary source for the two appearance previews.
  const metal=run.metalTime>0;
  const skin=metal?assets.metal:arctic?assets.snow:null;
  const custom=Boolean(skin?.complete&&skin.naturalWidth);
  const frame=custom?skin:assets.owls[Math.floor(t*(run.held?11:5))%assets.owls.length];
  ctx.save();ctx.translate(X,run.y);ctx.rotate(Math.max(-.28,Math.min(.35,run.vy/800)));
  if(metal){ctx.shadowBlur=14;ctx.shadowColor='#41e5ff';}
  else if(arctic){ctx.shadowBlur=8;ctx.shadowColor='#f1f8ff';}
  if(frame?.complete&&frame.naturalWidth){
    ctx.filter=custom?'none':metal?'grayscale(1) brightness(1.35) contrast(1.15)':arctic?'grayscale(1) brightness(1.55) contrast(.85)':'none';
    ctx.drawImage(frame,-48,-48,96,96);ctx.filter='none';
  }else{circle(ctx,0,0,23,metal?'#acb9c4':arctic?'#f1f5f3':'#965b37');circle(ctx,10,-5,7,'#fed65c');circle(ctx,12,-5,3,'#15202b');}
  if(metal){ctx.shadowBlur=0;ctx.strokeStyle='#54ebf5';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-32,8);ctx.lineTo(-12,17);ctx.lineTo(17,16);ctx.stroke();circle(ctx,-28,8,3,'#adffff');}
  ctx.restore();
  if(run.eventTime>0)text(ctx,run.lastEvent,W/2,156,17,metal?'#a2faff':'#fff','center');
  if(arctic){text(ctx,'GUST '+Math.round(run.storm*100)+'%  ·  SNOW OWL RESISTANCE',W/2,115,11,'#d9faff','center');}
  if(metal){
    const x=30,y=H-54,w=W-60;fill(ctx,'#11232a',x,y,w,6);fill(ctx,'#34d9e9',x,y,w*run.metalTime/METAL_SECONDS,6);
    text(ctx,'ARMOR  '+run.charges+'/'+METAL_CHARGES,W/2,y-11,13,'#c0feff','center');
  }
}
