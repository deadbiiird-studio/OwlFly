// Full public build test. Real canvas flight controls; only the external weather
// provider is replaced with a deterministic fixture. No game state or save seeding.
const { chromium }=require("playwright");
const {spawn,execFileSync}=require("node:child_process");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const release="a".repeat(40),root=fs.mkdtempSync(path.join(os.tmpdir(),"owlfly-pages-"));
const out=process.env.OWLFLY_SMOKE_OUT||os.tmpdir();fs.mkdirSync(out,{recursive:true});
fs.cpSync("web",root,{recursive:true});execFileSync(process.execPath,["tooling/prepare-pages.mjs",root,release],{stdio:"inherit"});
const port=18825,origin="http://127.0.0.1:"+port;
const server=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1","--directory",root],{stdio:"ignore"});
let browser;
async function main(){
 const {JOURNEY_ROUTES}=await import("../../src/core/journeyRoutes.js");
 const {journeyFlightTarget,journeyShouldFlap}=await import("./journey-flight-plan.mjs");
 for(let i=0;i<100;i++){try{if((await fetch(origin+"/play.html")).ok)break;}catch{}if(i===99)throw Error("server not ready");await sleep(100);}
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:384,height:832},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 let weatherCalls=0;const errors=[];
 await context.route("https://api.weather.gov/stations/**",async route=>{
  weatherCalls++;
  assert.match(route.request().url(),/\/stations\/KSAT\/observations\/latest$/);
  await route.fulfill({status:200,headers:{"access-control-allow-origin":"*","content-type":"application/geo+json"},
    body:JSON.stringify({properties:{timestamp:new Date().toISOString(),textDescription:"Light Rain"}})});
 });
 await context.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage,text=proto.fillText;
  const t=window.__integratedFlight={y:null,ready:0,last:""};
  proto.drawImage=function(img,...args){if(this.canvas.id==="game"&&img?.src?.includes("/sprites/owl_frame_"))t.y=this.getTransform().f*800/this.canvas.height;return draw.call(this,img,...args);};
  proto.fillText=function(label,...args){if(this.canvas.id==="game"&&["Tap to start","GO!"].includes(String(label))&&t.last!==label){t.last=label;if(label==="Tap to start")t.ready++;}return text.call(this,label,...args);};
 });
 const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
 async function shot(name){await page.screenshot({path:path.join(out,name+".png")});}
 async function flyMenu(){await page.locator("#startBtn").click({timeout:20000});await page.locator("#journeyEndless").waitFor({state:"visible",timeout:10000});}
 await page.goto(origin+"/play.html",{waitUntil:"domcontentloaded"});
 await flyMenu();
 assert.equal(weatherCalls,0,"weather off by default");
 await page.locator("#journeySupport").click();
 await page.getByRole("heading",{name:"Support without playing"}).waitFor();
 assert.equal(await page.locator("#journeyPanel").getByText("877-541-7905",{exact:true}).isVisible(),true);
 await page.locator('button[data-action="selection"]').click();
 await page.locator("#journeyAtlas").click();
 assert.equal(await page.getByRole("heading",{name:"Seattle, Washington"}).isVisible(),true);
 await shot("journey-atlas-initial");
 await page.locator('button[data-action="selection"]').click();
 await page.locator("#journeySky").click();
 await page.locator("#skyStation").selectOption("KSAT");
 await page.locator("#skyApply").click();
 await page.waitForFunction(()=>document.querySelector("#skyStatus")?.textContent.includes("rain"));
 assert.equal(weatherCalls,1);
 await shot("journey-skysync-rain");
 await page.locator('button[data-action="selection"]').click();
 // The prepared release must be complete and actually controlling the page.
 await page.waitForFunction(async()=>{
   const active=navigator.serviceWorker.controller;
   return !!active && (await caches.keys()).some(k=>k.endsWith("a".repeat(40)));
 },null,{timeout:30000});
 const sizes=await page.evaluate(async()=>{const c=await caches.open("owlfly-release-"+"a".repeat(40));return (await c.keys()).length;});
 assert.equal(sizes,JSON.parse(fs.readFileSync(path.join(root,"offline-manifest.json"),"utf8")).entries.length);
 await context.setOffline(true);
 await page.reload({waitUntil:"domcontentloaded"});
 await flyMenu();
 await page.locator("#journeySupport").click();
 await page.getByRole("heading",{name:"Support without playing"}).waitFor();
 await page.locator('button[data-action="selection"]').click();
 assert.equal(weatherCalls,1);
 await page.locator("#journeyStage1").click();
 const stages=["first-light","rooftop-rhythm","river-curve","skyweave","above-the-city","sound-crossing","cloudline","needle-and-sky"];
 for(let i=0;i<stages.length;i++){
   await page.waitForFunction(()=>window.__integratedFlight.last==="Tap to start");
   assert.equal(await page.locator("#journeyProgress").getAttribute("value"),"0");
   const ready=await page.evaluate(()=>window.__integratedFlight.ready);
   if(i===2){await shot("journey-river-ready-rain");await sleep(700);}
   await page.locator("#game").tap();
   await page.waitForFunction(()=>window.__integratedFlight.last==="GO!");
   let previous=null,lastTap=0;
   const deadline=Date.now()+70000;
   const captured=new Set();
   while(Date.now()<deadline&&!(await page.locator("#journeyArrival").isVisible())){
     const f=await page.evaluate(()=>({...window.__integratedFlight,distance:document.querySelector("#journeyProgress")?.value}));
     assert.equal(f.ready,ready,"flight crashed: "+stages[i]+" at "+f.distance);
     const threshold=journeyFlightTarget(JOURNEY_ROUTES[i],f.distance,i<2?382:385);
     const elapsed=(Date.now()-lastTap)/1000;
     if(f.y!==null&&previous!==null&&(i<2?f.y>threshold&&f.y>previous&&elapsed>.25:journeyShouldFlap(f.y,previous,threshold,elapsed))){
       await page.keyboard.press("Space");lastTap=Date.now();
     }
     // PAUSE is a normal game control; screenshot time cannot consume flight
     // time. Capture every new hazard in the first challenged stage.
     if(i===2)for(const [at,,,,,,,,,mode] of JOURNEY_ROUTES[i].encounters){
       if(mode&&f.distance>=at+10&&f.distance<at+15&&!captured.has(mode)){
         await page.keyboard.press("Escape");await sleep(80);
         await shot("journey-hazard-"+mode);captured.add(mode);
         await page.keyboard.press("Escape");
       }
     }
     previous=f.y;await sleep(22);
   }
   assert.ok(await page.locator("#journeyArrival").isVisible(),"arrival: "+stages[i]);
   if(i===2)assert.deepEqual([...captured].sort(),["ceiling","overpass","ufo"]);
   const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("owlfly_journey_v1")));
   assert.equal(saved.completed.length,i+1);
   assert.equal(saved.completed[i].stageId,stages[i]);
   if(i===4||i===7)await shot("journey-city-stamp-"+i);
   console.log("PASS real offline flight",stages[i],JSON.stringify(saved.completed[i]));
   if(i+1<stages.length)await page.locator('button[data-action="'+stages[i+1]+'"]').click();
 }
 await page.locator('button[data-action="atlas"]').click();
 assert.match(await page.locator("#journeyPanel").innerText(),/City stamps: 2 \/ 2/);
 await shot("journey-atlas-completed");
 // Cold navigation, not just remaining in an already loaded page.
 await page.goto(origin+"/support.html",{waitUntil:"domcontentloaded"});
 await page.getByRole("heading",{name:"Support without playing"}).waitFor();
 await page.goto(origin+"/play.html",{waitUntil:"domcontentloaded"});
 await flyMenu();
 await page.locator("#journeySky").click();
 await page.locator("#skyStation").selectOption("");
 await page.locator("#skyApply").click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("owlfly_sky_v1")).enabled===false);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("owlfly_sky_v1")).cache),null);
 assert.equal(weatherCalls,1);
 assert.deepEqual(errors,[]);
 console.log("PASS integrated website cold offline, city stamps, no hidden weather calls, weather opt-out and public support");
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{try{await browser?.close();}finally{server.kill();fs.rmSync(root,{recursive:true,force:true});}});
