/* Capture the real game; observe canvas draws and use normal keyboard input.
 * No game state, assets, scoring, or physics are modified. */
const {chromium}=require('playwright');
const fs=require('node:fs'), path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const out=path.resolve(process.argv[2]||'launch-media');
const web=path.resolve(process.argv[3]||'web');
const frames=path.join(out,'frames'),shots=path.join(out,'browser-screenshots');
fs.mkdirSync(frames,{recursive:true});fs.mkdirSync(shots,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const port=18794,origin='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',web],{stdio:'ignore'});
let browser;
async function main(){
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/index.html')).ok)break}catch{}if(i===99)throw Error('server not ready');await sleep(100)}
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:540,height:960},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
 await context.addInitScript(()=>{
   const p=CanvasRenderingContext2D.prototype;
   const originals={clear:p.clearRect,image:p.drawImage,text:p.fillText,fill:p.fill};
   const s=window.__launchCapture={y:null,clouds:[],buildings:[],label:'',hit:false,events:[]};
   const event=v=>{if(s.events.at(-1)!==v)s.events.push(v)};
   p.clearRect=function(...a){if(this.canvas.id==='game'){s.label='';s.hit=false;s.clouds=[];s.buildings=[];}return originals.clear.apply(this,a)};
   p.drawImage=function(img,...a){
     if(this.canvas.id==='game'&&a.length===4&&typeof img?.src==='string'){
       const src=img.src;
       if(src.includes('/sprites/owl_frame_'))s.y=this.getTransform().f*800/this.canvas.height;
       const hit=src.includes('/obstacles/buildings/')?s.buildings:src.includes('/obstacles/clouds/')?s.clouds:null;
       if(hit)hit.push({x:a[0]+a[2]/2,y:a[1],w:a[2],h:a[3]});
     }
     return originals.image.call(this,img,...a)
   };
   p.fillText=function(label,...a){if(this.canvas.id==='game'&&['Tap to start','GO!'].includes(String(label))){s.label=String(label);event(s.label)}return originals.text.call(this,label,...a)};
   p.fill=function(...a){if(this.canvas.id==='game'&&this.fillStyle==='#ffe3a0'){s.hit=true;event('hit')}return originals.fill.apply(this,a)};
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
 await page.locator('#startBtn').waitFor({state:'visible',timeout:20000});
 await page.waitForFunction(()=>document.querySelector('.twilightWordmark')?.naturalWidth>0);
 await page.screenshot({path:path.join(shots,'01-menu.png')});
 const cdp=await context.newCDPSession(page),timeline=[];
 let serial=0;
 cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
   // Acknowledge immediately, before writing, to avoid pausing the compositor.
   cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
   const ts=metadata.timestamp||Date.now()/1000;
   if(timeline.length&&ts<=timeline.at(-1).ts)return;
   const file=String(serial++).padStart(6,'0')+'.jpg';
   fs.writeFileSync(path.join(frames,file),Buffer.from(data,'base64'));
   timeline.push({file,ts});
 });
 await cdp.send('Page.enable');
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:1080,maxHeight:1920,everyNthFrame:2});
 await sleep(600);
 const marks={menu:Date.now()/1000};
 await page.locator('#startBtn').tap();
 await page.locator('#journeyEndless').tap({timeout:15000});
 await page.waitForFunction(()=>window.__launchCapture.events.includes('Tap to start'),null,{timeout:15000});
 marks.countdown=Date.now()/1000;
 await page.screenshot({path:path.join(shots,'02-countdown.png')});
 await page.locator('#game').tap();
 await page.waitForFunction(()=>window.__launchCapture.events.includes('GO!'),null,{timeout:10000});
 marks.go=Date.now()/1000;
 // Let the first attempt fail naturally, with the real collision animation.
 await page.waitForFunction(()=>window.__launchCapture.events.includes('hit'),null,{timeout:10000});
 marks.impact=Date.now()/1000;
 await page.waitForFunction(()=>window.__launchCapture.events.slice(window.__launchCapture.events.indexOf('hit')+1).includes('Tap to start'),null,{timeout:10000});
 marks.restart=Date.now()/1000;
 await page.locator('#game').tap();
 await page.waitForFunction(()=>window.__launchCapture.events.slice(window.__launchCapture.events.indexOf('hit')+1).includes('GO!'),null,{timeout:10000});
 marks.flight=Date.now()/1000;
 let lastY=null,lastTime=0,lastTap=0,peak=0,lastShot=0,flightSeconds=0,count=0;
 const controlUntil=Date.now()+27000;
 while(Date.now()<controlUntil){
   const s=await page.evaluate(()=>({...window.__launchCapture,score:Number(document.querySelector('#scorePill')?.textContent||0)}));
   const now=Date.now();
   if(!s.hit&&s.label==='Tap to start'&&now-lastTap>200){
     await page.keyboard.press('Space');lastTap=now;
   } else if(!s.hit&&s.label!=='Tap to start'&&Number.isFinite(s.y)){
     flightSeconds+=(lastTime?Math.min(now-lastTime,150):0)/1000;
     const building=s.buildings.filter(b=>b.x+b.w/2>=115).sort((a,b)=>a.x-b.x)[0];
     const cloud=building?s.clouds.filter(c=>Math.abs(c.x-building.x)<85).sort((a,b)=>Math.abs(a.x-building.x)-Math.abs(b.x-building.x))[0]:null;
     const target=building&&cloud?Math.max(210,Math.min(570,(building.y+cloud.y+cloud.h)/2)):380;
     const vy=lastY===null||now===lastTime?0:(s.y-lastY)*1000/(now-lastTime);
     if(now-lastTap>160&&(s.y>target+24&&vy>-30||s.y>target+85)){
       await page.keyboard.press('Space');lastTap=now;
     }
     if(s.score>peak)peak=s.score;
     if((s.score>0&&count===0)||(s.score>=2&&count===1)||(count===0&&now>controlUntil-16000)){
       if(now-lastShot>1200){
         count++;lastShot=now;
         await page.screenshot({path:path.join(shots,'0'+(2+count)+'-flight.png')});
       }
     }
   }
   lastY=s.y;lastTime=now;await sleep(45);
 }
 await cdp.send('Page.stopScreencast');await sleep(250);
 assert.ok(timeline.length>=150,'not enough actual compositor frames');
 assert.ok(flightSeconds>=8,'not enough actual flight footage');
 assert.ok(count>=1,'no flight screenshot');assert.deepEqual(errors,[]);
 const start=timeline[0].ts;
 const relative=Object.fromEntries(Object.entries(marks).map(([k,v])=>[k,Math.max(0,v-start)]));
 const duration=timeline.at(-1).ts-start;
 assert.ok(duration>=25,'capture unexpectedly short');
 const list=timeline.map((f,i)=>{
   const next=timeline[i+1];const seconds=next?Math.max(.001,next.ts-f.ts):1/30;
   return 'file '+f.file+'\nduration '+seconds.toFixed(6);
 }).join('\n')+'\nfile '+timeline.at(-1).file+'\n';
 fs.writeFileSync(path.join(frames,'input.ffconcat'),'ffconcat version 1.0\n'+list);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','1','-i',path.join(frames,'input.ffconcat'),'-vf','fps=30,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2','-an','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,'gameplay.mp4')],{stdio:'inherit'});
 fs.writeFileSync(path.join(out,'capture-evidence.json'),JSON.stringify({source:process.env.GITHUB_SHA||'local',type:'Unmodified OwlFly browser game; actual captured gameplay, scripted normal keyboard input; not native Android',marks:relative,duration,frames:timeline.length,peakScore:peak,flightSeconds,screenShots:fs.readdirSync(shots),audio:'No game audio in CDP capture'},null,2));
 console.log('Capture evidence',JSON.stringify({marks:relative,duration,peak,flightSeconds,count}));
 await context.close();
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server.kill()});
