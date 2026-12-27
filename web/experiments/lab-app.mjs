import {createRun,press,release,step,TARGET,WIDTH,HEIGHT} from './lab-engine.mjs';
import {paint} from './lab-renderer.mjs';
const $=s=>document.querySelector(s),canvas=$('#field'),ctx=canvas.getContext('2d');
const load=src=>{const img=new Image();img.src=src;return img;};
const assets={metal:load('./assets/metal-owl.webp'),snow:load('./assets/snowy-owl.webp'),owls:[0,1,2].map(i=>load('../assets/sprites/owl_frame_'+i+'.png')),
 buildings:[1,2,3].map(i=>load('../assets/obstacles/buildings/building_0'+i+'.png'))};
let run=createRun(),last=0,carry=0,pointer=null;
const shell=$('#game'),startPanel=$('#start'),startHeading=$('#startTitle'),startDescription=$('#startText'),
 btn=$('#primary'),score=$('#score'),detail=$('#detail'),instruction=$('#instruction');
canvas.width=WIDTH;canvas.height=HEIGHT;
function reset(mode){release(run);pointer=null;run=createRun(mode);carry=0;updateUI(true);}
function updateUI(force=false){
  const arctic=run.mode==='arctic';
  score.textContent=arctic?run.score+' / '+TARGET:String(run.score);
  detail.textContent=arctic?'LEMMINGS':'POINTS';
  instruction.textContent=arctic?'Hold to climb · Release to dive':'Tap to flap · Collect the energy core';
  if(force||run.status!=='playing') {
    startPanel.hidden=run.status==='playing';
    startHeading.textContent=run.status==='ready'?(arctic?'Arctic Hunt':'Metal Flight'):run.status==='won'?'Hunt complete':run.lastEvent;
    startDescription.textContent=run.status==='ready'?(arctic?'Catch 5 lemmings. Dive toward the snow, then climb clear of ice.':'Grab cyan cores. Smash the top of a rooftop with temporary armor.'):arctic?'Catch '+TARGET+' lemmings to complete the hunt.':'Points '+run.score+' · Rooftops smashed '+run.smashes;
    btn.textContent=run.status==='ready'?'Fly':'Fly again';
  }
}
function begin(){if(run.status==='lost'||run.status==='won')reset(run.mode);run.status='playing';startPanel.hidden=true;}
btn.addEventListener('click',begin);
for(const el of document.querySelectorAll('[data-mode]'))el.addEventListener('click',()=>{
  for(const tab of document.querySelectorAll('[data-mode]'))tab.setAttribute('aria-selected',String(tab===el));
  reset(el.dataset.mode);
});
canvas.addEventListener('pointerdown',e=>{if(run.status!=='playing'||pointer!==null)return;pointer=e.pointerId;canvas.setPointerCapture(pointer);press(run);});
function lift(e){if(e.pointerId===pointer){pointer=null;release(run);}}
canvas.addEventListener('pointerup',lift);canvas.addEventListener('pointercancel',lift);canvas.addEventListener('lostpointercapture',lift);
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&run.status==='playing'&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();press(run);}});
document.addEventListener('keyup',e=>{if(e.code==='Space')release(run);});
window.addEventListener('blur',()=>{pointer=null;release(run);carry=0;last=0;});
document.addEventListener('visibilitychange',()=>{pointer=null;release(run);carry=0;last=0;});
function frame(now){
  if(last)carry+=Math.min(.06,(now-last)/1000);last=now;
  while(carry>=1/120){step(run,1/120);carry-=1/120;}
  paint(ctx,run,assets);updateUI();requestAnimationFrame(frame);
}
updateUI(true);requestAnimationFrame(frame);
