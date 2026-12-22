import { GAME, OWL } from "../core/constants.js";
import { SKYWEAVE_PRESETS } from "../core/skyweave.js";
import { BUILDING_COLLISION_PROFILES, CLOUD_COLLISION_PROFILES } from "../engine/obstacleCollisionProfiles.js";

// Top edges generated from the committed PNG alpha bands (128 alpha, 2px inset).
const SKYWEAVE_CLOUD_TOPS = [[0.5571,0.5286,0.4857,0.4714,0.4,0.3762,0.3714,0.3857,0.4238,0.4476,0.519,0.5476],[0.5476,0.4905,0.4381,0.3857,0.3714,0.3714,0.3905,0.4476,0.4524,0.4905,0.5095,0.5571],[0.5571,0.5286,0.4714,0.4,0.3762,0.3667,0.3762,0.4143,0.4333,0.4857,0.5,0.5429],[0.519,0.4571,0.4429,0.3952,0.3857,0.3905,0.4333,0.4381,0.4667,0.5,0.5381],[0.5571,0.4667,0.4476,0.4429,0.3762,0.3619,0.3619,0.3762,0.4238,0.5476,0.5762],[0.4619,0.4429,0.381,0.3667,0.3714,0.3857,0.3952,0.4429,0.4714,0.4857,0.5381,0.5619]];
const SKYWEAVE_CLOUD_BOTTOMS = [0.6571, 0.6429, 0.6524, 0.6429, 0.681, 0.6571];

// One set of boxes serves both renderer and collision; scenery never participates.
function skyweaveImage(profile, maxWidth, maxHeight, cx, anchorY) {
  const scale = Math.min(maxWidth / profile.width, maxHeight / profile.height);
  const w = profile.width * scale, h = profile.height * scale;
  return { x: cx - w / 2, y: anchorY - h, w, h };
}
function skyweaveTranslate(rect, x) { return { ...rect, x: rect.x + x }; }

// A saucer is the union of two visible ellipses. Conservative interior
// bands use the same centres and radii as the renderer; decorative lights
// do not extend collision. The movement depends only on travelled distance.
function skyweaveEllipseBands(part) {
  const bands = [];
  for (let i = 0; i < 10; i++) {
    const left = -0.9 + i * 0.18, right = left + 0.18;
    const h = part.ry * Math.sqrt(1 - Math.max(left*left, right*right));
    bands.push({x:part.cx+left*part.rx,y:part.cy-h,w:(right-left)*part.rx,h:2*h});
  }
  return bands;
}

export class SkyweaveObstacle {
  constructor({ topH, gap, formation, atM, id, speed, x }) {
    this.active = true; this.passed = false; this.x = x;
    this.journeyAtM = atM; this.journeyId = id; this.speed = speed;
    this.topH = topH; this.gap = gap; this.formation = formation;
    const bp = BUILDING_COLLISION_PROFILES[formation.buildingSprite];
    const cp = CLOUD_COLLISION_PROFILES[formation.cloudSprite];
    const bs = SKYWEAVE_PRESETS[formation.buildingSize], cs = SKYWEAVE_PRESETS[formation.cloudSize];
    const roofEdge = Math.min(...bp.bands.map(b => b[2]));
    const ground = GAME.BASE_HEIGHT - 8;
    const maneuver = formation.maneuver;
    // A true open-sky encounter: no phantom pipe or roof behind the aircraft.
    if (maneuver === "ufo") {
      this.building = null; this.buildingBands = []; this.clouds = []; this.cloudBands = [];
      this.safeTop = 0; this.safeBottom = 260; // conservative high route above full sweep
      return;
    }
    const roofFloor = topH + gap - 60;
    const maxRoofHeight = (ground - roofFloor) / Math.max(.08, 1 - roofEdge);
    const roofTarget = maneuver === "overpass" ? 380 : maneuver === "ceiling" ? 535 : null;
    const roofHeight = roofTarget === null ? null : (ground - roofTarget) / (1 - roofEdge);
    const image = roofHeight === null
      ? skyweaveImage(bp, bs.buildingW, Math.min(bs.buildingH, maxRoofHeight), 39, ground)
      : skyweaveImage(bp, roofHeight * bp.width / bp.height, roofHeight, 39, ground);
    this.building = image;
    this.buildingBands = bp.bands.map(([x0,x1,edge]) => {
      const y = image.y + edge * image.h;
      return { x:image.x + x0*image.w, y, w:(x1-x0)*image.w, h:GAME.BASE_HEIGHT-y };
    });
    const offsets = cs.clouds === 1 ? [0] : cs.clouds === 2 ? [-22,22] : [-35,0,35];
    const visibleBottom = SKYWEAVE_CLOUD_BOTTOMS[formation.cloudSprite];
    this.clouds = offsets.map((offset, i) => {
      const box = skyweaveImage(cp, cs.cloudW * (i===0 ? 1 : .91), Math.min(cs.cloudH, topH-8), 39+offset, 0);
      box.y = topH - visibleBottom*box.h - (i%2)*12;
      return box;
    });
    if (maneuver === "overpass") {
      // The cloud touches the tall rooftop at its centre, leaving a real
      // flight lane above both. No invisible extension to the top edge.
      const box = skyweaveImage(cp, 270, 405, 39, 0);
      box.y = 430 - visibleBottom * box.h;
      this.clouds = [box];
    } else if (maneuver === "ceiling") {
      // Overlapping artwork actually covers the ceiling. Collision follows
      // every visible contour instead of filling transparent space.
      this.clouds = Array.from({length:7}, (_,i) => {
        const box = skyweaveImage(cp, 220, 330, 39, 0);
        box.y = 40 + 52*i - visibleBottom*box.h;
        return box;
      });
    }
    this.cloudBands = this.clouds.flatMap(box => cp.bands.map(([x0,x1,edge], i) => {
      const upper = SKYWEAVE_CLOUD_TOPS[formation.cloudSprite][i];
      return { x:box.x+x0*box.w, y:box.y+upper*box.h, w:(x1-x0)*box.w, h:(edge-upper)*box.h };
    }));
    this.safeTop = Math.max(...this.clouds.map(b => b.y+visibleBottom*b.h));
    this.safeBottom = Math.min(...this.buildingBands.map(b=>b.y));
    if(maneuver === "overpass") {
      this.safeTop = 0;
      this.safeBottom = Math.min(...this.cloudBands.map(b=>b.y),this.safeBottom);
    }
  }
  getUfoGeometry() {
    if(this.formation.maneuver !== "ufo") return null;
    const x = this.x + 39;
    // Crosses the ordinary middle flight band; predictable, not homing.
    const y = 365 + 65 * Math.sin((OWL.X - x) / 135);
    return {
      dome:{cx:x,cy:y-7,rx:24,ry:21},
      hull:{cx:x,cy:y+7,rx:47,ry:15},
    };
  }
  getRects() {
    const ufo=this.getUfoGeometry();
    return {
      top:{ bands:ufo ? [...skyweaveEllipseBands(ufo.dome),...skyweaveEllipseBands(ufo.hull)]
        : this.cloudBands.map(b=>skyweaveTranslate(b,this.x)), spriteIndex:ufo?null:this.formation.cloudSprite },
      bottom:{ bands:this.buildingBands.map(b=>skyweaveTranslate(b,this.x)), spriteIndex:this.formation.buildingSprite },
    };
  }
  getSkyweaveGeometry() {
    return {
      clouds:this.clouds.map(b=>skyweaveTranslate(b,this.x)), building:this.building?skyweaveTranslate(this.building,this.x):null,
      ufo:this.getUfoGeometry(),
      cloudSprite:this.formation.cloudSprite, buildingSprite:this.formation.buildingSprite,
    };
  }
  // All visual bounds (not just collision bands) must be outside the pickup corridor.
  pickupAt(distanceUnits) {
    if (this.formation.drift === null) return null;
    const margin = 38, lo = this.safeTop + margin, hi = this.safeBottom - margin;
    if (hi-lo < 36) return null;
    const mid = (lo+hi)/2;
    const amplitude = Math.min(24,(hi-lo)/4);
    const center = Math.max(lo+amplitude, Math.min(hi-amplitude, mid + this.formation.drift));
    return { id:this.journeyId, x:this.x+39,
      y:center+amplitude*Math.sin(distanceUnits/85+this.journeyId), r:10 };
  }
}
