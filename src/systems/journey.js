import { OWL, SPAWN } from "../core/constants.js";
import { JOURNEY_UNITS_PER_M } from "../core/journeyRoutes.js";
import { skyweaveDescriptor } from "../core/skyweave.js";
import { SkyweaveObstacle } from "./skyweaveObstacle.js";
import { ObstaclePair } from "../engine/entities/obstaclePair.js";
import { circleAabbIntersect } from "../engine/collision.js";

// The same bands used for gameplay collisions determine a full encounter clear.
function journeyRightEdge(rects) {
  return Math.max(...[...rects.top.bands, ...rects.bottom.bands].map(b => b.x + b.w));
}

export class JourneyDirector {
  constructor(route) {
    this.route = route;
    this.reset();
  }

  reset() {
    this.status = "ready";
    this.distanceUnits = 0;
    this.nextEncounter = 0;
    this.active = [];
    this.cleared = new Set();
    this.collected = new Set();
  }

  start() {
    if (this.status === "ready") this.status = "active";
  }

  advance(dt) {
    if (this.status !== "active" || !Number.isFinite(dt) || dt <= 0) return;
    this.distanceUnits = Math.min(this.route.distanceM * JOURNEY_UNITS_PER_M,
      this.distanceUnits + this.route.speed * dt);
    while (this.nextEncounter < this.route.encounters.length) {
      const tuple = this.route.encounters[this.nextEncounter];
      const [atM, topH, gap, sequenceId] = tuple;
      if (this.distanceUnits < atM * JOURNEY_UNITS_PER_M) break;
      const formation = skyweaveDescriptor(tuple);
      const obstacle = formation
        ? new SkyweaveObstacle({x:SPAWN.SPAWN_X, topH, gap, formation, atM, id:sequenceId, speed:this.route.speed})
        : new ObstaclePair();
      if (!formation) obstacle.spawn({ x: SPAWN.SPAWN_X, topH, gap, sequenceId, speed: this.route.speed });
      obstacle.journeyAtM = atM;
      obstacle.journeyId = sequenceId;
      this.active.push(obstacle);
      this.nextEncounter++;
    }
    for (const obstacle of this.active) {
      obstacle.x = SPAWN.SPAWN_X - (this.distanceUnits - obstacle.journeyAtM * JOURNEY_UNITS_PER_M);
    }
    this.active = this.active.filter(o => !o.passed || journeyRightEdge(o.getRects()) >= -40);
  }

  checkEncounters(circle) {
    if (this.status !== "active") return false;
    const records = this.active.map(o => ({ o, rects: o.getRects() }));
    // A collision on the same step as a finish always wins.
    if (records.some(({ rects: { top, bottom } }) =>
      circleAabbIntersect(circle.cx, circle.cy, circle.r, top) ||
      circleAabbIntersect(circle.cx, circle.cy, circle.r, bottom))) {
      this.crash();
      return false;
    }
    for (const { o, rects } of records) {
      if (!o.passed && journeyRightEdge(rects) < circle.cx - circle.r) {
        o.passed = true;
        this.cleared.add(o.journeyId);
      }
    }
    return true;
  }

  get pickups() {
    return this.active.filter(o=>!this.collected.has(o.journeyId))
      .map(o=>o.pickupAt?.(this.distanceUnits)).filter(Boolean);
  }
  collectPickups(circle) {
    if (this.status !== "active") return 0;
    let count=0;
    for (const pickup of this.pickups) {
      if ((circle.cx-pickup.x)**2+(circle.cy-pickup.y)**2 <= (circle.r+pickup.r)**2) {
        this.collected.add(pickup.id); count++;
      }
    }
    return count;
  }
  get pickupTotal() { return this.route.encounters.filter(tuple=>skyweaveDescriptor(tuple)?.drift != null).length; }

  crash() {
    if (this.status === "active") this.status = "crashed";
  }

  get distanceM() { return this.distanceUnits / JOURNEY_UNITS_PER_M; }
  get arrivalX() { return OWL.X + (this.route.distanceM - this.distanceM) * JOURNEY_UNITS_PER_M; }
  get arrivalVisible() {
    return this.cleared.size === this.route.encounters.length && this.route.distanceM - this.distanceM <= 12;
  }

  finishIfReady() {
    if (this.status !== "active" || this.distanceM < this.route.distanceM ||
        this.cleared.size !== this.route.encounters.length) return null;
    this.status = "completed";
    return {
      stageId: this.route.id, routeVersion: this.route.version,
      distanceM: this.route.distanceM, encountersCleared: this.cleared.size, completed: true,
      drift: this.collected.size,
    };
  }
}
