import test from "node:test";
import assert from "node:assert/strict";
import { SkySync, mapSkyObservation } from "../src/core/skySync.js";
import { journeyWeatherTheme } from "../src/render/journeyScenery.js";
const hour=3600000,now=Date.parse("2026-12-22T16:00:00Z");
const obs=(label,time=now)=>({properties:{textDescription:label,timestamp:new Date(time).toISOString()}});
function fixture(fetcher,time=now,raw=null){
  let clock=time, value=raw?JSON.stringify(raw):null;
  const storage={getItem:()=>value,setItem:(k,v)=>{value=v;}};
  const sync=new SkySync({storage,fetcher,now:()=>clock,timeoutMs:20});
  return {sync,setTime:t=>clock=t,storage,value:()=>JSON.parse(value)};
}
test("weather mapping is explicit and malformed observations fail closed",()=>{
  for(const [label,want] of [["Fair","clear"],["A Few Clouds","partly cloudy"],["Overcast","overcast"],["Light Rain","rain"],["Heavy Snow","snow"],["Thunderstorm Rain","thunderstorm"],["Fog/Mist","fog"]]){
    assert.equal(mapSkyObservation(obs(label)).condition,want);
  }
  assert.equal(mapSkyObservation(obs("Unavailable")),null);
  assert.equal(mapSkyObservation({properties:{textDescription:"Rain"}}),null);
});
test("default is offline, opt-in requests only an airport station, and disabling deletes cache",async()=>{
  let requests=[];
  const f=fixture(async (url,opts)=>{requests.push({url,opts});return {ok:true,json:async()=>obs("Light Rain")};});
  assert.equal(await f.sync.refreshIfNeeded(),false);assert.equal(requests.length,0);
  f.sync.configure("KSAT");assert.equal(await f.sync.refreshIfNeeded(),true);
  assert.equal(f.sync.snapshot().condition,"rain");
  assert.equal(requests[0].url,"https://api.weather.gov/stations/KSAT/observations/latest");
  assert.equal(requests[0].opts.credentials,"omit");
  assert.equal(await f.sync.refreshIfNeeded(true),false,"bounded refresh");
  f.sync.configure("");assert.equal(f.sync.snapshot().source,"OwlFly sky");
  assert.equal(f.value().cache,null);assert.equal(f.value().station,null);
});
test("3 and 24-hour cache policy is based on observation time and stale consent",async()=>{
  const f=fixture(async()=>{throw new Error("offline");},now,{enabled:true,station:"KSEA",allowStale:false,cache:{station:"KSEA",condition:"snow",observed:now-2*hour}});
  assert.equal(f.sync.snapshot().source,"recent");
  f.setTime(now+2*hour);assert.equal(f.sync.snapshot().source,"OwlFly sky");
  f.sync.configure("KSEA",true);assert.equal(f.sync.snapshot().source,"last known");
  assert.equal(await f.sync.refreshIfNeeded(),false);
  f.setTime(now+23*hour);assert.equal(f.sync.snapshot().source,"OwlFly sky");assert.equal(f.value().cache,null);
});
test("timeout, quota and opt-out during pending request cannot change later snapshots",async()=>{
  const hang=fixture(()=>new Promise(()=>{}));
  hang.sync.configure("KSAT");assert.equal(await hang.sync.refreshIfNeeded(),false);
  assert.equal(hang.sync.snapshot().source,"OwlFly sky");
  const rate=fixture(async()=>({ok:false,status:429}));rate.sync.configure("KSAT");assert.equal(await rate.sync.refreshIfNeeded(),false);
  let release;const slow=fixture(()=>new Promise(r=>release=r));slow.sync.configure("KSAT");
  const pending=slow.sync.refreshIfNeeded();slow.sync.configure("");release({ok:true,json:async()=>obs("Rain")});
  assert.equal(await pending,false);assert.equal(slow.value().cache,null);
});
test("weather changes sky styling without mutating theme or physics",()=>{
  const theme={sky:{top:"#000"},stars:{enabled:true},clouds:{alpha:.1}};
  for(const condition of ["rain","snow","overcast","clear","thunderstorm","fog"]){
    const altered=journeyWeatherTheme(theme,{condition,daypart:"day"});
    assert.notEqual(altered.sky.top,theme.sky.top);
    assert.deepEqual(theme,{sky:{top:"#000"},stars:{enabled:true},clouds:{alpha:.1}});
  }
});
