import { getJourneyCity } from "../core/journeyCities.js";
import { getRoutePickupTotal } from "../core/journeyRoutes.js";
import { drawCityPostcard } from "../render/journeyScenery.js";
import { SKY_SYNC_STATIONS, describeSky } from "../core/skySync.js";
import { OWLFLY_SUPPORT_HTML } from "../core/supportResources.js";

export class JourneyUI {
  constructor(root) { this.el=root; this.view="hidden"; this.hide(); }
  hide() {
    if(this.el.contains(document.activeElement))document.activeElement.blur();
    this.el.classList.add("hidden");this.el.innerHTML="";this.view="hidden";
  }
  present(markup,action,view="selection"){
    this.view=view;
    this.el.innerHTML='<section class="journeyPanelInner panel" aria-label="'+(view==="arrival"?"Arrival":"OwlFly "+view)+'">'+markup+'</section>';
    this.el.classList.remove("hidden");
    for(const button of this.el.querySelectorAll("button:not(:disabled)")){
      const activate=()=>action(button.dataset.action);
      button.addEventListener("click",activate);
      button.addEventListener("keydown",event=>{
        if(event.code!=="Enter"&&event.code!=="Space")return;
        event.preventDefault();event.stopPropagation();if(!event.repeat)activate();
      });
    }
    for(const control of this.el.querySelectorAll("input,select"))control.addEventListener("keydown",e=>e.stopPropagation());
  }
  showSelection(stages,city,action){
    const current=stages.filter(s=>s.route.region===city.name);
    this.present(`
      <h2>Choose your flight</h2>
      <div class="journeyNav"><button type="button" data-action="atlas" id="journeyAtlas">Cities</button><button type="button" data-action="sky" id="journeySky">Sky settings</button><button type="button" data-action="support" id="journeySupport">Support</button></div>
      <button type="button" class="primary journeyChoice" id="journeyEndless" data-action="endless">Endless Flight <small>Fly for your best score</small></button>
      <canvas class="cityPostcard" width="480" height="270" aria-label="${city.name} illustrated skyline"></canvas>
      <h3>Journey · ${city.name}</h3>
      ${current.some(({route,unlocked})=>unlocked&&route.version===2)?"<p>Fly above floating clouds, below cloud banks, and dodge moving saucers.</p>":""}
      ${current.map(({route,unlocked,completed,bestDrift})=>`
        <button type="button" class="journeyChoice" id="journeyStage${stages.findIndex(s=>s.route===route)+1}" data-action="${route.id}" ${unlocked?"":"disabled"}>
          ${route.name} <small>${route.distanceM} m · ${completed?"Completed":unlocked?"Ready to fly":"Locked"}${completed&&getRoutePickupTotal(route)? " · ◇ "+bestDrift+"/"+getRoutePickupTotal(route):""}</small>
        </button>`).join("")}
      <button type="button" data-action="home">Back</button>
    `,action);
    drawCityPostcard(this.el.querySelector("canvas"),city);
  }
  showAtlas(records,action){
    this.present(`
      <h2>Flight atlas</h2>
      <p>City stamps: ${records.filter(r=>r.stamped).length} / ${records.length}</p>
      ${records.map(({city,complete,total,stamped,unlocked})=>`<article class="cityRecord">
        <canvas class="cityPostcard" width="480" height="270" data-city="${city.id}" aria-label="${city.name} illustrated skyline"></canvas>
        <h3>${city.name}, ${city.region}</h3><p>${complete} / ${total} routes · ${stamped?"City stamp earned":unlocked?"Open":"Locked"}</p>
        <button type="button" data-action="city:${city.id}" ${unlocked?"":"disabled"}>${unlocked?"Explore routes":"Complete previous chapter"}</button>
      </article>`).join("")}
      <button type="button" data-action="selection">Back</button>
    `,action,"atlas");
    for(const r of records)drawCityPostcard(this.el.querySelector('[data-city="'+r.city.id+'"]'),r.city);
  }
  showSky(sync,action){
    const current=sync.snapshot();
    this.present(`
      <h2>SkySync</h2>
      <p>Optional area weather from US National Weather Service airport observations. It changes the atmosphere only—not the route or difficulty. No GPS or account is used.</p>
      <label for="skyStation">Choose your local sky</label>
      <select id="skyStation"><option value="">OwlFly sky (offline default)</option>${SKY_SYNC_STATIONS.map(s=>`<option value="${s.id}" ${sync.data.station===s.id?"selected":""}>${s.name}</option>`).join("")}</select>
      <label class="skyCheck"><input id="skyStale" type="checkbox" ${sync.data.allowStale?"checked":""}> Allow last-known sky up to 24 hours old</label>
      <p id="skyStatus" role="status">${sync.status==="loading"?"Refreshing… ":sync.status==="unavailable"?"Weather unavailable; using available fallback. ":""}${describeSky(current)}</p>
      <p>Choosing a city and applying sends the airport station and ordinary connection information to the NWS. Turning off clears the saved station and weather. Changes apply to the next attempt.</p>
      <button type="button" class="primary" data-action="apply-sky" id="skyApply" ${sync.status==="loading"?"disabled":""}>Apply / refresh</button>
      <button type="button" data-action="selection">Back</button>
    `,id=>id==="apply-sky"?action(id,this.el.querySelector("#skyStation").value,this.el.querySelector("#skyStale").checked):action(id),"sky");
  }
  showSupport(action){
    this.present(OWLFLY_SUPPORT_HTML+'<button type="button" data-action="selection">Back</button>',action,"support");
  }
  showArrival(route,next,saved,action,receipt,cityStamped){
    const city=getJourneyCity(route);
    const total=getRoutePickupTotal(route);
    this.present(`
      <canvas class="cityPostcard" width="480" height="270" aria-label="${city.name} illustrated skyline"></canvas>
      <h2 id="journeyArrival">Arrival reached</h2>
      <p>${route.destination??city.destination} · ${route.name} · ${route.distanceM} m completed</p>
      ${total?`<p>◇ Drift collected: ${receipt?.drift??0} / ${total} (optional)</p>`:""}
      ${cityStamped?`<p><strong>${city.name} city stamp earned</strong></p>`:""}
      ${next?`<button type="button" class="primary" data-action="${next.id}">Continue to ${next.name}</button>`:"<p>All available routes completed.</p>"}
      ${saved?"":'<p role="status">Progress is available this session but could not be saved.</p>'}
      <button type="button" data-action="${route.id}">Fly this route again</button>
      <button type="button" data-action="atlas">Flight atlas</button>
      <button type="button" data-action="selection">Choose flight</button>
    `,action,"arrival");
    drawCityPostcard(this.el.querySelector("canvas"),city);
  }
}
