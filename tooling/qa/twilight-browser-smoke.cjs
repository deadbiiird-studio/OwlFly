const {spawn}=require('node:child_process');
const {readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync}=require('node:fs');
const WebSocket=globalThis.WebSocket || require('ws');
const assert=require('node:assert/strict');
const path=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=process.cwd();
const profile=mkdtempSync(path.join(require('node:os').tmpdir(),'owlfly-twilight-chrome-'));
const portEnv=process.env.OWLFLY_SMOKE_PORT || '18823';
const outputDir=process.env.OWLFLY_SMOKE_OUT || require('node:os').tmpdir();
mkdirSync(outputDir,{recursive:true});
const server=spawn('python3',['-m','http.server',portEnv,'--bind','127.0.0.1','--directory',path.join(root,'web')],{stdio:'ignore'});
const chrome=spawn(process.env.OWLFLY_CHROME_BIN || 'chromium',['--headless','--no-sandbox','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
let socket;
async function main(){
 let port;
 for(let i=0;i<80;i++){try{port=readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break}catch{await sleep(100)}}
 assert.ok(port,'Chrome debug port');
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})});
 let id=0; const pending=new Map(), errors=[];
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}}else if(m.method==='Runtime.exceptionThrown'){errors.push(m.params.exceptionDetails.text)}});
 function cdp(method,params={}){return new Promise((resolve,reject)=>{const seq=++id;pending.set(seq,{resolve,reject});socket.send(JSON.stringify({id:seq,method,params}));setTimeout(()=>{if(pending.delete(seq))reject(Error('timeout '+method))},8000).unref()})}
 async function ev(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
 async function until(expression,ms=6000){let start=Date.now();while(Date.now()-start<ms){if(await ev(expression))return;await sleep(80)}throw Error('timeout '+expression)}
 async function shot(name){const {data}=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(outputDir,name+'.png'),Buffer.from(data,'base64'))}
 await cdp('Page.enable'); await cdp('Runtime.enable');
 // Observe the canvas itself, rather than inferring round behavior from hidden DOM.
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`(() => {
   const trace = window.__owlflyRoundTrace = [];
   const proto = CanvasRenderingContext2D.prototype;
   const push = (event) => { if (trace[trace.length - 1] !== event) trace.push(event); };
   const text = proto.fillText, fill = proto.fill, rect = proto.fillRect;
   proto.fillText = function(label, ...rest) {
     if (this.canvas.id === 'game' && ['3','2','1','GO!'].includes(String(label))) push(String(label));
     return text.call(this, label, ...rest);
   };
   proto.fill = function(...args) {
     if (this.canvas.id === 'game' && this.fillStyle === '#ffe3a0') push('stunned');
     return fill.apply(this,args);
   };
   proto.fillRect = function(x,y,w,h) {
     if (this.canvas.id === 'game' && x === 0 && y === 0 && w === 480 && h === 800 &&
         (this.fillStyle.startsWith('rgba(0, 0, 0,') || this.fillStyle === '#000000')) push('fade');
     return rect.call(this,x,y,w,h);
   };
 })();`});

 for(const [w,h] of [[360,640],[384,832],[832,384],[1280,720]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate',{url:'http://127.0.0.1:'+portEnv+'/index.html?viewport='+w});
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

  const privacy=await ev("(()=>{const a=document.querySelector('#privacyLink'),r=a.getBoundingClientRect(),b=document.querySelector('#startBtn').getBoundingClientRect(); return {href:a.getAttribute('href'),h:r.height,inside:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,overlap:!(r.bottom<=b.top||r.top>=b.bottom||r.right<=b.left||r.left>=b.right),hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===a}})()");
  assert.equal(privacy.href,'./privacy.html');
  assert.ok(privacy.h>=44 && privacy.inside && !privacy.overlap && privacy.hit,'privacy link is visible, separate and tappable');
  console.log('PASS viewport',w,h,JSON.stringify(b));
  const owlBounds = "(()=>{const r=document.querySelector('.menuFlightOwl').getBoundingClientRect();return {x:r.x,y:r.y,bottom:r.bottom}})()";
  await until("document.querySelector('.menuFlightOwl').getBoundingClientRect().x > 0");
  const idleA=await ev(owlBounds); await sleep(200); const idleB=await ev(owlBounds);
  assert.ok(idleB.x > idleA.x, 'idle owl travels right');
  if(w===384 || w===832) await shot('owlfly-twilight-'+w);
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:b.center,y:b.y+b.h/2,button:'left',clickCount:1});
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.center,y:b.y+b.h/2,button:'left',clickCount:1});
  await until("document.querySelector('#menu').classList.contains('menuDeparting')");
  const reverseA=await ev(owlBounds); await sleep(170); const reverseB=await ev(owlBounds);
  assert.ok(reverseB.x < reverseA.x, 'departure owl travels left');
  assert.ok(reverseB.y > idleB.y && reverseB.bottom <= h, 'departure uses lower flight band');
  assert.equal(await ev("getComputedStyle(document.querySelector('.menuFlightOwl')).transform"), 'matrix(-1, 0, 0, 1, 0, 0)');
  if(w===384 || w===832) await shot('owlfly-departure-'+w);
  await until("document.querySelector('#menu').classList.contains('hidden') && !document.querySelector('#hud').classList.contains('hidden')");
  assert.equal(await ev("document.querySelector('#menu').classList.contains('twilightMenu')"),false);
  console.log('PASS Fly enters round; menu art removed');
  if(w===384){
   await until("window.__owlflyRoundTrace.includes('3')");
   await shot('owlfly-countdown-polished');
   await until("window.__owlflyRoundTrace.includes('stunned')",10000);
   await shot('owlfly-impact-polished');
   await until("window.__owlflyRoundTrace.slice(window.__owlflyRoundTrace.indexOf('stunned')+1).includes('3')",4000);
   const trace=await ev('window.__owlflyRoundTrace');
   const required=['3','2','1','GO!','stunned','fade','3'];
   let cursor=-1;
   for(const event of required){cursor=trace.indexOf(event,cursor+1);assert.ok(cursor>=0,'missing '+event+' in '+trace.join(','))}
   assert.equal(await ev("document.querySelector('#gameover').classList.contains('hidden')"),true);
   await shot('owlfly-restart-polished');
   console.log('PASS visible 3-2-1-GO, collision pose, fade, automatic countdown; no game-over panel');
  }

 }
 await cdp('Emulation.setDeviceMetricsOverride',{width:384,height:832,deviceScaleFactor:1,mobile:false});
 await cdp('Page.navigate',{url:'http://127.0.0.1:'+portEnv+'/home.html'});
 await until("document.querySelector('.homeIntro') && getComputedStyle(document.querySelector('.homeIntro')).visibility==='visible'");
 assert.equal(await ev("document.querySelector('.homeIntro').textContent.trim()"), "");
 await until("getComputedStyle(document.querySelector('.homeIntro')).visibility==='hidden'");
 await until("document.querySelector('.homeWordmark').naturalWidth>0");
 assert.equal(await ev("document.querySelector('.twilightFly').getAttribute('href')"),'./play.html');
 assert.equal(await ev("!!document.querySelector('a[href=\"./privacy.html\"]') && !!document.querySelector('#how-to-fly')"),true);
 await shot('owlfly-twilight-home');
 console.log('PASS homepage intro dismissal, shared wordmark, player/privacy/guide links');
 assert.deepEqual(errors,[]);
 console.log('PASS no uncaught browser runtime exceptions');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{socket?.close();chrome.kill();server.kill();setTimeout(()=>{try{rmSync(profile,{recursive:true,force:true})}catch{}},400)});
