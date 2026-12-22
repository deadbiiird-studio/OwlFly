import { JOURNEY_CITIES } from "./journeyCities.js";
import { JOURNEY_ROUTES, getJourneyRoute, getRoutePickupTotal } from "./journeyRoutes.js";

export const JOURNEY_STORAGE_KEY = "owlfly_journey_v1";

function cleanJourneyProgress(raw) {
  const completed = [];
  // Only accept a consecutive chain of known completions. Explicit prior route versions retain earned access.
  if (raw?.version === 1 && Array.isArray(raw.completed)) {
    for (const route of JOURNEY_ROUTES) {
      const record = raw.completed.find(item=>item?.stageId===route.id && (item.routeVersion===route.version || (route.priorVersion !== undefined && item.routeVersion===route.priorVersion)) && item.completed===true);
      if (!record) break;
      const total = getRoutePickupTotal(route);
      const bestDrift = Number.isInteger(record.bestDrift) ? Math.max(0,Math.min(total,record.bestDrift)) : 0;
      completed.push({stageId:route.id,routeVersion:record.routeVersion,completed:true,...(total?{bestDrift}: {})});
    }
  }
  return { version: 1, completed };
}

export function loadJourneyProgress(storage) {
  try {
    return cleanJourneyProgress(JSON.parse((storage ?? globalThis.localStorage).getItem(JOURNEY_STORAGE_KEY)));
  } catch {
    return cleanJourneyProgress(null);
  }
}

export function getJourneyStages(progress) {
  const completed = cleanJourneyProgress(progress).completed;
  return JOURNEY_ROUTES.map((route, index) => ({
    route, completed: index < completed.length, unlocked: index <= completed.length, bestDrift:completed[index]?.bestDrift ?? 0,
  }));
}

export function getJourneyCityRecords(progress) {
  const stages=getJourneyStages(progress);
  return JOURNEY_CITIES.map(city=>{
    const routes=stages.filter(s=>s.route.region===city.name);
    const complete=routes.filter(s=>s.completed).length;
    return {city, stages:routes, complete, total:routes.length, stamped:routes.length>0 && complete===routes.length, unlocked:routes.some(s=>s.unlocked)};
  });
}
export function recordJourneyCompletion(progress, receipt, storage) {
  const current = cleanJourneyProgress(progress);
  const route = getJourneyRoute(receipt?.stageId);
  if (!route || receipt.completed !== true || receipt.routeVersion !== route.version ||
      receipt.distanceM !== route.distanceM || receipt.encountersCleared !== route.encounters.length ||
      !getJourneyStages(current).find(stage => stage.route === route)?.unlocked) {
    return { progress: current, saved: false, accepted: false };
  }
  const total=getRoutePickupTotal(route);
  const drift=receipt.drift ?? 0;
  if (!Number.isInteger(drift)||drift<0||drift>total) return {progress:current,saved:false,accepted:false};
  let record=current.completed.find(item=>item.stageId===route.id);
  if(!record){record={stageId:route.id,routeVersion:route.version,completed:true};current.completed.push(record);}
  record.routeVersion=route.version;
  if(total) record.bestDrift=Math.max(record.bestDrift??0,drift);
  try {
    (storage ?? globalThis.localStorage).setItem(JOURNEY_STORAGE_KEY, JSON.stringify(current));
    return { progress: current, saved: true, accepted: true };
  } catch {
    // Keep the unlocked route available for this session even if saving fails.
    return { progress: current, saved: false, accepted: true };
  }
}
