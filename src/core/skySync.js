// Approximate, manually chosen airport observation; never GPS or a forecast for safety decisions.
export const SKY_SYNC_KEY = "owlfly_sky_v1";
export const SKY_SYNC_STATIONS = Object.freeze([
  {id:"KSAT",name:"San Antonio, TX"}, {id:"KSEA",name:"Seattle, WA"},
  {id:"KJFK",name:"New York, NY"}, {id:"KORD",name:"Chicago, IL"},
  {id:"KSFO",name:"San Francisco, CA"}, {id:"KDFW",name:"Dallas–Fort Worth, TX"},
  {id:"KHOU",name:"Houston, TX"}, {id:"KAUS",name:"Austin, TX"},
].map(Object.freeze));
export const SKY_CONDITIONS = Object.freeze(["clear","partly cloudy","overcast","rain","snow","thunderstorm","fog"]);
const SKY_HOUR=3600000;
function skyStation(id){return SKY_SYNC_STATIONS.find(s=>s.id===id);}
export function mapSkyObservation(data) {
  const p=data?.properties, text=String(p?.textDescription??"").toLowerCase();
  const observed=Date.parse(p?.timestamp);
  if (!Number.isFinite(observed)) return null;
  let condition=null;
  if (/thunder/.test(text)) condition="thunderstorm";
  else if (/snow|ice pellets|sleet|flurr/.test(text)) condition="snow";
  else if (/rain|drizzle|showers/.test(text)) condition="rain";
  else if (/fog|mist|haze/.test(text)) condition="fog";
  else if (/overcast|mostly cloudy/.test(text)) condition="overcast";
  else if (/cloud|partly/.test(text)) condition="partly cloudy";
  else if (/clear|fair|sunny/.test(text)) condition="clear";
  return condition?{condition,observed}:null;
}
function cleanSkyData(raw,now){
  const station=skyStation(raw?.station)?.id??null;
  const enabled=raw?.enabled===true&&!!station;
  const cache=raw?.cache;
  return {enabled,station:enabled?station:null,allowStale:enabled&&raw.allowStale===true,
    cache:enabled&&cache?.station===station&&SKY_CONDITIONS.includes(cache.condition)&&
      Number.isFinite(cache.observed)&&cache.observed<=now+60000&&now-cache.observed<=24*SKY_HOUR?{
        station,condition:cache.condition,observed:cache.observed
      }:null};
}
export function skyDaypart(date=new Date()){
  const h=date.getHours();return h<6||h>=20?"night":h<8?"dawn":h<18?"day":"dusk";
}
export class SkySync {
  constructor({storage,fetcher,now=()=>Date.now(),timeoutMs=5000}={}){
    this.storage=storage;this.fetcher=fetcher??((...args)=>globalThis.fetch(...args));this.now=now;
    this.timeoutMs=timeoutMs;this.generation=0;this.pending=null;this.controller=null;this.lastAttempt=-Infinity;this.status="idle";
    let raw;try{raw=JSON.parse((storage??globalThis.localStorage).getItem(SKY_SYNC_KEY));}catch{}
    this.data=cleanSkyData(raw,this.now());
  }
  save(){try{(this.storage??globalThis.localStorage).setItem(SKY_SYNC_KEY,JSON.stringify(this.data));}catch{}}
  configure(station, allowStale=false){
    const enabled=!!skyStation(station);
    const changed=this.data.station!==station||this.data.enabled!==enabled;
    if(changed){this.generation++;this.controller?.abort();this.pending=null;this.status="idle";this.lastAttempt=-Infinity;}
    this.data=cleanSkyData({enabled,station,allowStale,cache:changed?null:this.data.cache},this.now());
    this.save();
  }
  snapshot(){
    const now=this.now(), data=cleanSkyData(this.data,now);
    if(this.data.cache&&!data.cache){this.data=data;this.save();}
    const cache=data.cache,age=cache?Math.max(0,now-cache.observed):Infinity,daypart=skyDaypart(new Date(now));
    const accepted=cache&&(age<=3*SKY_HOUR||(data.allowStale&&age<=24*SKY_HOUR));
    return Object.freeze(accepted?{condition:cache.condition,daypart,source:age<=3*SKY_HOUR?"recent":"last known",city:skyStation(data.station).name,observed:cache.observed}
      :{condition:"clear",daypart,source:"OwlFly sky",city:null,observed:null});
  }
  refreshIfNeeded(force=false){
    if(!this.data.enabled)return Promise.resolve(false);
    if(this.pending)return this.pending;
    const now=this.now();
    if(now-this.lastAttempt<(force?30000:5*60000))return Promise.resolve(false);
    if(!force&&this.data.cache&&now-this.data.cache.observed<60*60000)return Promise.resolve(false);
    this.lastAttempt=now;
    const station=this.data.station, generation=this.generation, controller=new AbortController();
    this.controller=controller;this.status="loading";
    const run=(async()=>{
      let timer;
      try{
        const request=(async()=>{
          const response=await this.fetcher("https://api.weather.gov/stations/"+station+"/observations/latest",{
            signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer",headers:{Accept:"application/geo+json"}
          });
          if(!response.ok)throw Error("Weather unavailable");
          return mapSkyObservation(await response.json());
        })();
        const observation=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error("Weather timeout"));},this.timeoutMs);})]);
        if(generation!==this.generation)return false;
        if(!observation||observation.observed>this.now()+60000||this.now()-observation.observed>24*SKY_HOUR)throw Error("Invalid observation");
        this.data.cache={station,...observation};this.status="available";this.save();return true;
      }catch{if(generation===this.generation)this.status="unavailable";return false;}
      finally{clearTimeout(timer);if(generation===this.generation){this.pending=null;this.controller=null;}}
    })();
    this.pending=run;return run;
  }
}
export function describeSky(snapshot) {
  if (!snapshot || snapshot.source==="OwlFly sky") return "OwlFly sky · "+(snapshot?.daypart??"night");
  return snapshot.city+" · "+snapshot.condition+" · "+snapshot.source+" ("+new Date(snapshot.observed).toLocaleString()+")";
}
