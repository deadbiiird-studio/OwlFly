import { skyweaveDescriptor } from "./skyweave.js";
import { JOURNEY_CITIES } from "./journeyCities.js";
import { GAME, OBSTACLE } from "./constants.js";

// Versioned, deterministic route drafts. Distances are game units, not GPS.
export const JOURNEY_UNITS_PER_M = 20;
export const JOURNEY_ROUTES = Object.freeze([
  Object.freeze({
    id: "first-light", version: 1, name: "First Light", region: "San Antonio",
    distanceM: 120, speed: 245, destination: "Downtown skyline",
    encounters: Object.freeze([
      [8, 265, 268, 101], [28, 275, 268, 102],
      [48, 260, 268, 103], [68, 270, 268, 104],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "rooftop-rhythm", version: 1, name: "Rooftop Rhythm", region: "San Antonio",
    distanceM: 180, speed: 245, destination: "Rooftop corridor",
    encounters: Object.freeze([
      [8, 265, 250, 201], [28, 285, 250, 202], [48, 255, 250, 203],
      [68, 280, 250, 204], [88, 255, 250, 205], [108, 275, 250, 206],
      [128, 265, 250, 207],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "river-curve", version: 2, priorVersion: 1, name: "The River Curve", region: "San Antonio",
    distanceM: 240, speed: 245, destination: "Riverfront overlook",
    encounters: Object.freeze([
      [8,245,268,301,1,1,2,2,null], [29,315,250,302,3,3,5,0,-42],
      [50,205,268,303,5,0,1,3,null,"overpass"], [71,250,268,304,7,2,3,1,42],
      [92,315,250,305,9,4,4,0,null,"ceiling"], [113,225,268,306,11,1,6,4,-42],
      [134,275,268,307,12,2,2,3,null,"ufo"], [155,245,268,308,13,0,5,1,null],
      [176,265,268,309,4,2,3,2,null],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "skyweave", version: 2, priorVersion: 1, name: "SkyWeave", region: "San Antonio",
    distanceM: 300, speed: 245, destination: "Downtown opening",
    encounters: Object.freeze([
      [8,245,268,401,1,2,1,1,null,"overpass"], [29,310,246,402,3,4,5,0,-46],
      [50,200,250,403,5,0,2,4,46], [71,245,268,404,7,1,3,1,null,"ceiling"],
      [92,335,244,405,9,3,4,2,-46], [113,235,260,406,11,2,6,3,null,"ufo"],
      [134,190,254,407,12,1,1,4,46], [155,245,268,408,13,0,5,1,null,"overpass"],
      [176,320,246,409,10,4,2,2,-46], [197,220,260,410,6,1,4,3,null,"ceiling"],
      [218,270,268,411,8,2,6,1,42], [239,245,268,412,2,0,3,0,null,"ufo"],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "above-the-city", version: 2, priorVersion: 1, name: "Above the City", region: "San Antonio",
    distanceM: 360, speed: 245, destination: "Tower of the Americas vista",
    encounters: Object.freeze([
      [8,245,268,501,1,1,2,2,null,"overpass"], [29,335,246,502,3,4,5,0,-46],
      [50,190,254,503,5,0,1,4,46], [71,245,268,504,7,2,3,1,null,"ceiling"],
      [92,310,246,505,9,3,4,3,-46], [113,210,256,506,11,1,6,4,46],
      [134,245,268,507,12,0,2,1,null,"ufo"], [155,335,244,508,13,4,5,0,-46],
      [176,200,252,509,10,1,1,4,46], [197,245,268,510,6,2,4,1,null,"overpass"],
      [218,320,246,511,8,3,6,3,-46], [239,220,256,512,2,1,2,2,null,"ceiling"],
      [260,290,254,513,4,4,3,0,46], [281,245,268,514,7,0,5,1,null,"ufo"],
      [302,265,268,515,9,2,1,1,null],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "sound-crossing", version: 2, priorVersion: 1, name: "Sound Crossing", region: "Seattle",
    distanceM: 120, speed: 245, destination: "Waterfront overlook",
    encounters: Object.freeze([
      [8,245,268,601,2,1,3,2,null,"overpass"], [28,300,268,602,8,3,5,0,-42],
      [48,220,268,603,6,0,1,3,null,"ufo"], [68,260,268,604,12,2,4,1,42],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "cloudline", version: 2, priorVersion: 1, name: "Cloudline", region: "Seattle",
    distanceM: 180, speed: 245, destination: "Mountain horizon",
    encounters: Object.freeze([
      [8,245,268,701,1,1,5,2,null,"overpass"], [29,320,246,702,10,4,2,0,-46],
      [50,210,256,703,5,0,6,4,46], [71,245,268,704,8,2,1,1,null,"ceiling"],
      [92,300,250,705,3,3,4,3,-46], [113,220,268,706,13,1,3,1,null,"ufo"],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "needle-and-sky", version: 2, priorVersion: 1, name: "Needle and Sky", region: "Seattle",
    distanceM: 240, speed: 245, destination: "Space Needle vista",
    encounters: Object.freeze([
      [8,245,268,801,3,2,2,1,null,"overpass"], [29,335,246,802,13,4,1,0,-46],
      [50,195,256,803,7,0,6,4,46], [71,245,268,804,11,2,4,1,null,"ceiling"],
      [92,310,246,805,5,3,5,2,-46], [113,210,256,806,12,1,3,4,46],
      [134,245,268,807,8,0,2,1,null,"ufo"], [155,315,250,808,9,4,4,0,-46],
      [176,245,268,809,1,1,5,1,null,"ceiling"],
    ].map(Object.freeze)),
  }),
]);

export function getRoutePickupTotal(route) { return route.encounters.filter(tuple => skyweaveDescriptor(tuple)?.drift != null).length; }

export function getJourneyRoute(id) {
  return JOURNEY_ROUTES.find(route => route.id === id) ?? null;
}

export function validateJourneyRoutes(routes = JOURNEY_ROUTES) {
  const stages = new Set(), ids = new Set();
  for (const route of routes) {
    if (typeof route.id!=="string" || !route.id || stages.has(route.id) || !JOURNEY_CITIES.some(c=>c.name===route.region) || !Number.isFinite(route.distanceM) || route.distanceM <= 0 ||
        !Number.isFinite(route.speed) || route.speed <= 0 || route.speed > OBSTACLE.SPEED_MAX ||
        !Number.isInteger(route.version) || route.version < 1 || !route.encounters?.length) throw Error("Invalid route");
    stages.add(route.id);
    let prev = -12;
    for (const tuple of route.encounters) {
      const [at, top, gap, id] = tuple;
      if (![at, top, gap, id].every(Number.isInteger) || at < 8 || at-prev < 20 ||
          top < OBSTACLE.MIN_TOP || gap < OBSTACLE.MIN_GAP || gap > OBSTACLE.MAX_GAP ||
          top+gap > GAME.BASE_HEIGHT-OBSTACLE.MIN_BOTTOM || ids.has(id)) throw Error("Invalid encounter " + id);
      skyweaveDescriptor(tuple);
      ids.add(id); prev=at;
    }
    if (route.distanceM-prev < 38) throw Error("Missing safe arrival run-out");
  }
  return true;
}
validateJourneyRoutes();
