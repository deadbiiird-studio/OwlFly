const {spawn}=require('node:child_process');
const {writeFileSync,mkdirSync}=require('node:fs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=process.cwd();
const portEnv=process.env.OWLFLY_SMOKE_PORT || '18823';
const outputDir=process.env.OWLFLY_SMOKE_OUT || require('node:os').tmpdir();
mkdirSync(outputDir,{recursive:true});
const server=spawn('python3',['-m','http.server',portEnv,'--bind','127.0.0.1','--directory',path.join(root,'web')],{stdio:'ignore'});
let browser;
async function main(){
 const origin='http://127.0.0.1:'+portEnv;
 for(let i=0;i<100;i++){
  try { if((await fetch(origin+'/index.html')).ok) break; }catch{}
  if(i===99) throw Error('Local game server did not start');
  await sleep(100);
 }
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({reducedMotion:'no-preference'});
 let page, session;
 const errors=[], externalRequests=[];
 async function freshPage(w,h) {
  if (page) await page.close();
  page=await context.newPage();
  await page.setViewportSize({width:w,height:h});
  await page.bringToFront();
  session=await context.newCDPSession(page);
  page.on('request',request=>{
   const url=request.url();
   if(/^https?:/.test(url) && new URL(url).origin!==origin) externalRequests.push(url);
  });
  page.on('pageerror',error=>errors.push(error.stack || error.message));
  await cdp('Page.enable'); await cdp('Runtime.enable');
 }
 function cdp(method,params={}){return session.send(method,params)}
 async function ev(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
 async function until(expression,ms=12000){let start=Date.now();while(Date.now()-start<ms){if(await ev(expression))return;await sleep(80)}console.error('Failed browser state:',JSON.stringify(await ev("({trace:window.__owlflyRoundTrace,visibility:document.visibilityState,focus:document.hasFocus(),hud:document.querySelector('#hud')?.className,menu:document.querySelector('#menu')?.className})")),JSON.stringify(errors));await shot('failure-'+Date.now());throw Error('timeout '+expression)}
 async function shot(name){const {data}=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(outputDir,name+'.png'),Buffer.from(data,'base64'))}
 // Observe the canvas itself, rather than inferring round behavior from hidden DOM.
 const observeRound = `(() => {
   const trace = window.__owlflyRoundTrace = [];
   const proto = CanvasRenderingContext2D.prototype;
   const push = (event) => { if (trace[trace.length - 1] !== event) trace.push(event); };
   const text = proto.fillText, fill = proto.fill, rect = proto.fillRect;
   proto.fillText = function(label, ...rest) {
     if (this.canvas.id === 'game' && ['Tap to start','GO!'].includes(String(label))) push(String(label));
     return text.call(this, label, ...rest);
   };
   proto.fill = function(...args) {
     if (this.canvas.id === 'game' && this.fillStyle === '#ffe3a0') push('stunned');
     return fill.apply(this,args);
   };
   proto.fillRect = function(x,y,w,h) {
     if (this.canvas.id === 'game' && x === 0 && y === 0 && w === 480 && h === 800 &&
         (typeof this.fillStyle === 'string' && (this.fillStyle.startsWith('rgba(0, 0, 0,') || this.fillStyle === '#000000'))) push('fade');
     return rect.call(this,x,y,w,h);
   };
 })();`;

 for(const [w,h] of [[360,640],[384,832],[832,384],[1280,720]]){
  await freshPage(w,h);
  await page.goto(origin+'/index.html?viewport='+w,{waitUntil:'domcontentloaded'});
  await until("document.querySelector('#brandIntro:not(.hidden)') !== null");
  await until("Number(getComputedStyle(document.querySelector('.brandEmblem')).opacity) > .95");
  assert.deepEqual(await ev("[...document.querySelectorAll('.brandWords span')].map(e=>e.textContent)"), ["From","A","Birds","Eye","View"]);
  if(w===384 || w===832) await shot('owlfly-marker-'+w);
  if(w===384){
   await until("Number(getComputedStyle(document.querySelector('.brandWords span:nth-child(3)')).opacity) > .95");
   assert.equal(await ev("[...document.querySelectorAll('.brandWords span')].filter(e=>Number(getComputedStyle(e).opacity)>.05).length"),1);
   await shot('owlfly-splash-word');
  }
  await until("document.querySelector('#startBtn') && !document.querySelector('#menu').classList.contains('hidden')");
  await until("document.querySelector('.twilightWordmark').complete && document.querySelector('.twilightWordmark').naturalWidth > 0");
  const b=await ev("(()=>{const b=document.querySelector('#startBtn').getBoundingClientRect(); const m=document.querySelector('.twilightWordmark').getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,center:b.x+b.width/2,wordcenter:m.x+m.width/2,wordtop:m.top,wordbottom:m.bottom,buttons:document.querySelectorAll('#menu button').length,scene:getComputedStyle(document.querySelector('#menu')).backgroundImage}})()");
  assert.equal(b.buttons,1);assert.ok(Math.abs(b.center-w/2)<2);assert.ok(Math.abs(b.wordcenter-w/2)<2);assert.ok(b.y+b.h<=h && b.wordtop>=0 && b.wordbottom<=b.y);assert.ok(b.h>=48);assert.match(b.scene,/twilight-scene/);

  if (w===384) {
   // Simulate Capacitor 8's native Android CSS inset fallback, not gameplay.
   const inset=await ev("(()=>{const root=document.documentElement,a=document.querySelector('#privacyLink');root.style.setProperty('--safe-area-inset-bottom','48px');const r=a.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y)===a;root.style.removeProperty('--safe-area-inset-bottom');return {clearance:innerHeight-r.bottom,hit};})()");
   assert(inset.clearance>=56 && inset.hit,"privacy hit target is clear of a 48px Android navigation inset");
  }
  const privacy=await ev("(()=>{const a=document.querySelector('#privacyLink'),r=a.getBoundingClientRect(),b=document.querySelector('#startBtn').getBoundingClientRect(); return {href:a.getAttribute('href'),h:r.height,inside:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,overlap:!(r.bottom<=b.top||r.top>=b.bottom||r.right<=b.left||r.left>=b.right),hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===a}})()");
  assert.equal(privacy.href,'./privacy.html');
  assert.ok(privacy.h>=44 && privacy.inside && !privacy.overlap && privacy.hit,'privacy link is visible, separate and tappable');
  console.log('PASS viewport',w,h,JSON.stringify(b));
  const owlBounds = "(()=>{const r=document.querySelector('.menuFlightOwl').getBoundingClientRect();return {x:r.x,y:r.y,bottom:r.bottom}})()";
  await until("document.querySelector('.menuFlightOwl').getBoundingClientRect().x > 0");
  const idleA=await ev(owlBounds); await sleep(200); const idleB=await ev(owlBounds);
  assert.ok(idleB.x > idleA.x, 'idle owl travels right');
  if(w===384 || w===832) await shot('owlfly-twilight-'+w);
  if(w===384) await ev(observeRound);
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:b.center,y:b.y+b.h/2,button:'left',clickCount:1});
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.center,y:b.y+b.h/2,button:'left',clickCount:1});
  await until("document.querySelector('#menu').classList.contains('menuDeparting')");
  const reverseA=await ev(owlBounds); await sleep(170); const reverseB=await ev(owlBounds);
  assert.ok(reverseB.x < reverseA.x, 'departure owl travels left');
  assert.ok(reverseB.y > idleB.y && reverseB.bottom <= h, 'departure uses lower flight band');
  assert.equal(await ev("getComputedStyle(document.querySelector('.menuFlightOwl')).transform"), 'matrix(-1, 0, 0, 1, 0, 0)');
  if(w===384 || w===832) await shot('owlfly-departure-'+w);
  await page.locator('#journeyEndless').waitFor({state:'visible'});
  assert.equal(await page.locator('#journeyStage2').isDisabled(),true);
  await page.locator('#journeyEndless').click();
  await until("document.querySelector('#menu').classList.contains('hidden') && !document.querySelector('#hud').classList.contains('hidden')");
  assert.equal(await ev("document.querySelector('#menu').classList.contains('twilightMenu')"),false);
  console.log('PASS Fly enters round; menu art removed');
  if(w===384){
   await until("window.__owlflyRoundTrace.includes('Tap to start')");
   await shot('owlfly-ready-polished');
   await sleep(3600);
   assert.equal(await ev("window.__owlflyRoundTrace.includes('GO!')"),false,'ready waits beyond old countdown');
   await page.locator('#game').click();
   await until("window.__owlflyRoundTrace.includes('GO!')");
   await until("window.__owlflyRoundTrace.includes('stunned')",10000);
   await shot('owlfly-impact-polished');
   await until("window.__owlflyRoundTrace.slice(window.__owlflyRoundTrace.indexOf('stunned')+1).includes('Tap to start')",4000);
   const trace=await ev('window.__owlflyRoundTrace');
   const required=['Tap to start','GO!','stunned','fade','Tap to start'];
   let cursor=-1;
   for(const event of required){cursor=trace.indexOf(event,cursor+1);assert.ok(cursor>=0,'missing '+event+' in '+trace.join(','))}
   assert.equal(await ev("document.querySelector('#gameover').classList.contains('hidden')"),true);
   await shot('owlfly-restart-polished');
   await sleep(3600);
   assert.equal(await ev("window.__owlflyRoundTrace.filter(e=>e==='GO!').length"),1,'restart also waits');
   await page.locator('#game').click();
   await until("window.__owlflyRoundTrace.filter(e=>e==='GO!').length===2");
   console.log('PASS tap-to-start, collision pose, fade, and player-controlled restart; no game-over panel');
  }

 }
 await freshPage(384,832);
 // Observe rendered flight geometry and operate normal input. No state mutation.
 await page.addInitScript(() => {
   const proto = CanvasRenderingContext2D.prototype;
   const draw = proto.drawImage, text = proto.fillText;
   const trace = window.__journeyTrace = { y:null, ready:0, last:"" };
   proto.drawImage = function(img, ...args) {
     if (this.canvas.id === "game" && img?.src?.includes("/sprites/owl_frame_")) {
       trace.y = this.getTransform().f * 800 / this.canvas.height;
     }
     return draw.call(this, img, ...args);
   };
   proto.fillText = function(label, ...args) {
     if (this.canvas.id === "game" && ["Tap to start","GO!"].includes(String(label)) && trace.last !== label) {
       trace.last = label;
       if (label === "Tap to start") trace.ready++;
     }
     return text.call(this, label, ...args);
   };
 });
 await page.goto(origin+'/index.html?journey=1',{waitUntil:'domcontentloaded'});
 await page.locator('#startBtn').click({timeout:15000});
 await page.locator('#journeyStage1').click({timeout:15000});
 await until("window.__journeyTrace.ready === 1 && document.querySelector('#journeyProgress')?.value === 0");
 await sleep(3600);
 assert.equal(await ev("document.querySelector('#journeyProgress').value"),0);
 await page.locator('#game').click();
 await until("window.__journeyTrace.ready === 2 && document.querySelector('#journeyProgress')?.value === 0",12000);
 assert.equal(await ev("localStorage.getItem('owlfly_journey_v1')"),null);
 // Once loaded, Journey needs no connectivity to complete and save locally.
 await context.setOffline(true);
 await page.locator('#game').click();
 await until("window.__journeyTrace.last === 'GO!'");
 const deadline=Date.now()+35000;
 let lastTap=0, previousY=null;
 while(Date.now()<deadline && !(await page.locator('#journeyArrival').isVisible())){
   const y=await ev('window.__journeyTrace.y');
   if (y!==null && y>382 && previousY!==null && y>previousY && Date.now()-lastTap>250) {
     await page.keyboard.press('Space');
     lastTap=Date.now();
   }
   previousY=y;
   assert.equal(await ev("window.__journeyTrace.ready"),2,"unexpected crash during clear flight");
   await sleep(24);
 }
 assert.ok(await page.locator('#journeyArrival').isVisible(),'arrival panel reached using normal input');
 await shot('owlfly-journey-arrival');
 const saved=await ev("JSON.parse(localStorage.getItem('owlfly_journey_v1'))");
 assert.deepEqual(saved.completed,[{stageId:'first-light',routeVersion:1,completed:true}]);
 await page.locator('button[data-action="selection"]').click();
 assert.equal(await page.locator('#journeyStage2').isEnabled(),true);
 await shot('owlfly-journey-unlocked');
 await context.setOffline(false);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#startBtn').click({timeout:15000});
 await page.locator('#journeyStage2').waitFor({state:'visible'});
 assert.equal(await page.locator('#journeyStage2').isEnabled(),true);
 console.log('PASS Journey waits, retries, reaches arrival offline, unlocks and persists across reload');

 await freshPage(384,832);
 await page.goto(origin+'/home.html',{waitUntil:'domcontentloaded'});
 await until("document.querySelector('.homeIntro') && getComputedStyle(document.querySelector('.homeIntro')).visibility==='visible'");
 assert.equal(await ev("document.querySelector('.homeIntro').textContent.trim()"), "");
 await until("getComputedStyle(document.querySelector('.homeIntro')).visibility==='hidden'");
 await until("document.querySelector('.homeWordmark').naturalWidth>0");
 assert.equal(await ev("document.querySelector('.twilightFly').getAttribute('href')"),'./play.html');
 assert.equal(await ev("!!document.querySelector('a[href=\"./privacy.html\"]') && !!document.querySelector('#how-to-fly')"),true);
 await shot('owlfly-twilight-home');
 console.log('PASS homepage intro dismissal, shared wordmark, player/privacy/guide links');
 assert.deepEqual(externalRequests,[],'game and website shell must not initiate third-party network requests');
 assert.deepEqual(errors,[]);
 console.log('PASS no uncaught browser runtime exceptions');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{try{await browser?.close()}finally{server.kill()}});
