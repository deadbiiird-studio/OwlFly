// QA-only altitude controller. It reads published encounter geometry and
// issues normal flap inputs; the shipped game never imports this fixture.
import { OWL, SPAWN } from "../../src/core/constants.js";
import { JOURNEY_UNITS_PER_M } from "../../src/core/journeyRoutes.js";
import { skyweaveDescriptor } from "../../src/core/skyweave.js";
import { SkyweaveObstacle } from "../../src/systems/skyweaveObstacle.js";

export function journeyFlightTarget(route, distanceM, baseline = 385) {
  if (route.version < 2) return baseline;
  const radius=OWL.RADIUS*OWL.HIT_RADIUS_SCALE;
  const units=distanceM*JOURNEY_UNITS_PER_M;
  for (const tuple of route.encounters) {
    const [atM,topH,gap,id]=tuple;
    if (distanceM<atM) break;
    const formation=skyweaveDescriptor(tuple);
    const x=SPAWN.SPAWN_X-units+atM*JOURNEY_UNITS_PER_M;
    const obstacle=new SkyweaveObstacle({x,topH,gap,formation,atM,id,speed:route.speed});
    const {top,bottom}=obstacle.getRects();
    if(Math.max(...[...top.bands,...bottom.bands].map(b=>b.x+b.w))<OWL.X-radius-4)continue;
    const delta=baseline-385;
    if(formation.maneuver==="overpass")return obstacle.safeBottom-55+delta;
    if(formation.maneuver==="ceiling")return (obstacle.safeTop+obstacle.safeBottom)/2+30+delta;
    if(formation.maneuver==="ufo")return obstacle.safeBottom-25+delta;
    return Math.max(365,Math.min(530,(obstacle.safeTop+obstacle.safeBottom)/2+45+delta));
  }
  return baseline;
}

export function journeyShouldFlap(y,previous,target,elapsed) {
  return elapsed>=0.20 && y>target && (y>previous || y>target+42);
}
