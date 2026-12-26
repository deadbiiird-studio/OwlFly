import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Renderer, cloudTailDipGeometry } from "../../../src/render/renderer.js";
import { GAME, OBSTACLE, OWL, SPAWN } from "../../../src/core/constants.js";
import { ObstaclePair, UFO_PATROL, getUfoEncounter } from "../../../src/engine/entities/obstaclePair.js";

const ROOT = process.cwd();

function makeCtx() {
  const gradient = { addColorStop() {} };
  const pattern = {};
  const target = {
    canvas: null,
    measureText(text) { return { width: String(text || "").length * 8 }; },
    createLinearGradient() { return gradient; },
    createRadialGradient() { return gradient; },
    createPattern() { return pattern; },
    getImageData() { return { data: new Uint8ClampedArray(4) }; },
    putImageData() {},
    isPointInPath() { return false; },
    isPointInStroke() { return false; },
  };

  return new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      return () => undefined;
    },
    set(obj, prop, value) {
      obj[prop] = value;
      return true;
    },
  });
}

function makeCanvas() {
  const ctx = makeCtx();
  const canvas = {
    width: GAME.BASE_WIDTH,
    height: GAME.BASE_HEIGHT,
    getContext() { return ctx; },
    getBoundingClientRect() {
      return { width: GAME.BASE_WIDTH, height: GAME.BASE_HEIGHT };
    },
  };
  ctx.canvas = canvas;
  return canvas;
}

function makeReadyImage(width = 160, height = 160) {
  return { complete: true, naturalWidth: width, naturalHeight: height, width, height };
}

function makeObstacle() {
  const o = new ObstaclePair();
  o.spawn({
    x: SPAWN.SPAWN_X ?? GAME.BASE_WIDTH + 40,
    topH: 220,
    gap: OBSTACLE.MIN_GAP,
    speed: OBSTACLE.BASE_SPEED,
  });
  return o;
}

test("runtime renderer: helper draw calls referenced by renderer.js are defined", () => {
  const rendererPath = path.join(ROOT, "src", "render", "renderer.js");
  const source = fs.readFileSync(rendererPath, "utf8");
  const declared = new Set([...source.matchAll(/function\s+(draw[A-Z]\w*)\s*\(/g)].map((m) => m[1]));
  const called = new Set([...source.matchAll(/(?<!\.)\b(draw[A-Z]\w*)\s*\(/g)].map((m) => m[1]));

  const missing = [...called].filter((name) => !declared.has(name));
  assert.deepEqual(missing, [], `missing renderer helper(s): ${missing.join(", ")}`);
});

test("runtime renderer: collision debug overlay is query-gated and uses live geometry", () => {
  const renderer = fs.readFileSync(
    path.join(ROOT, "src", "render", "renderer.js"),
    "utf8"
  );

  assert.match(renderer, /debugHitboxes/);
  assert.match(renderer, /mode === "playing"/);
  assert.match(renderer, /owl\.getCircle\(\)/);
  assert.match(renderer, /obstacle\.getRects\(\)/);
  assert.match(renderer, /top\?\.bands/);
  assert.match(renderer, /bottom\?\.bands/);
});

test("runtime renderer: production bundle has no unresolved draw helper calls", () => {
  const bundlePath = path.join(ROOT, "web", "game.js");
  assert.ok(fs.existsSync(bundlePath), "web/game.js missing; run npm run build first");
  const bundle = fs.readFileSync(bundlePath, "utf8");

  const declared = new Set([...bundle.matchAll(/function\s+(draw[A-Z]\w*)\s*\(/g)].map((m) => m[1]));
  const called = new Set([...bundle.matchAll(/(?<!\.)\b(draw[A-Z]\w*)\s*\(/g)].map((m) => m[1]));
  const missing = [...called].filter((name) => !declared.has(name));

  assert.deepEqual(missing, [], `production bundle missing draw helper(s): ${missing.join(", ")}`);
});

test("runtime renderer: production bundle includes sprite collision profiles before ObstaclePair", () => {
  const bundlePath = path.join(ROOT, "web", "game.js");
  assert.ok(fs.existsSync(bundlePath), "web/game.js missing; run npm run build first");
  const bundle = fs.readFileSync(bundlePath, "utf8");

  const buildingProfilesAt = bundle.indexOf("const BUILDING_COLLISION_PROFILES");
  const cloudProfilesAt = bundle.indexOf("const CLOUD_COLLISION_PROFILES");
  const obstaclePairAt = bundle.indexOf("class ObstaclePair");

  assert.ok(buildingProfilesAt >= 0, "production bundle missing BUILDING_COLLISION_PROFILES");
  assert.ok(cloudProfilesAt >= 0, "production bundle missing CLOUD_COLLISION_PROFILES");
  assert.ok(obstaclePairAt >= 0, "production bundle missing ObstaclePair");
  assert.ok(buildingProfilesAt < obstaclePairAt, "building collision profiles must load before ObstaclePair");
  assert.ok(cloudProfilesAt < obstaclePairAt, "cloud collision profiles must load before ObstaclePair");
});

test("runtime renderer: production bundle includes gap-aware visual fit before ObstaclePair and Renderer", () => {
  const bundlePath = path.join(ROOT, "web", "game.js");
  assert.ok(fs.existsSync(bundlePath), "web/game.js missing; run npm run build first");
  const bundle = fs.readFileSync(bundlePath, "utf8");

  const visualFitAt = bundle.indexOf("function fitBuildingSpriteHeight");
  const obstaclePairAt = bundle.indexOf("class ObstaclePair");
  const rendererAt = bundle.indexOf("class Renderer");

  assert.ok(visualFitAt >= 0, "production bundle missing fitBuildingSpriteHeight");
  assert.ok(obstaclePairAt > visualFitAt, "visual fit must load before ObstaclePair");
  assert.ok(rendererAt > visualFitAt, "visual fit must load before Renderer");
});

test("runtime renderer: production bundle includes atmosphere geometry before Renderer", () => {
  const bundlePath = path.join(ROOT, "web", "game.js");
  assert.ok(fs.existsSync(bundlePath), "web/game.js missing; run npm run build first");
  const bundle = fs.readFileSync(bundlePath, "utf8");

  const contractAt = bundle.indexOf("const ENVIRONMENT_LAYER_CONTRACT");
  const generatorAt = bundle.indexOf("function getCityLayerSegments");
  const rendererAt = bundle.indexOf("class Renderer");

  assert.ok(contractAt >= 0, "production bundle missing ENVIRONMENT_LAYER_CONTRACT");
  assert.ok(generatorAt >= 0, "production bundle missing getCityLayerSegments");
  assert.ok(rendererAt >= 0, "production bundle missing Renderer");
  assert.ok(contractAt < rendererAt, "environment contract must load before Renderer");
  assert.ok(generatorAt < rendererAt, "environment geometry generator must load before Renderer");
});

test("runtime renderer: a normal frame renders with sprite arrays and no browser canvas implementation", () => {
  const renderer = new Renderer(makeCanvas());
  renderer.setOwlFrames(makeReadyImage(), makeReadyImage(), makeReadyImage());
  renderer.setGlideOwlFrames(makeReadyImage(), makeReadyImage(), makeReadyImage());
  renderer.setRewardSprite(makeReadyImage(286, 234));
  renderer.setObstacleSprites({
    clouds: Array.from({ length: 6 }, () => makeReadyImage(140, 210)),
    buildings: Array.from({ length: 13 }, () => makeReadyImage(213, 320)),
  });

  const state = {
    mode: "playing",
    paused: false,
    settings: { reducedMotion: true },
    owl: { x: OWL.X, y: GAME.BASE_HEIGHT / 2, rot: 0 },
    spawner: { active: [makeObstacle()] },
    rewards: [{ active: true, x: 260, y: 360, r: 14 }],
    playPhase: "glide",
    fractureProgress: 1,
    glideTimer: 3.4,
    reentryTimer: 0,
    theme: "night",
  };

  assert.doesNotThrow(() => renderer.render(state));
});


test("runtime renderer: multiple towers render exactly one UFO hull and one active cone", () => {
  const canvas=makeCanvas();
  const renderer=new Renderer(canvas);
  const sheet=makeReadyImage(640,480);
  renderer.setUfoSheet(sheet);
  const draws=[];
  canvas.getContext().drawImage=(...args)=>{if(args[0]===sheet)draws.push(args);};
  const active=[0,1,2].map(i=>{
    const o=new ObstaclePair();
    o.spawn({x:140+i*200,topH:200,gap:245,speed:245,towerHeight:290,sequenceId:16+i});
    return o;
  });
  const spawner={active,ufoAge:UFO_PATROL.duration*(OWL.X+54)/(GAME.BASE_WIDTH+108)};
  const state={mode:"playing",paused:false,settings:{reducedMotion:true},owl:{x:OWL.X,y:360,rot:0},spawner,theme:"night"};
  const ufo=getUfoEncounter(spawner);
  renderer.render(state);
  assert.equal(draws.length,2,"one cone texture and one hull");
  const hull=draws.find(args=>args[3]===130);
  assert.ok(hull);
  assert.equal(hull[5],ufo.x-54);
  draws.length=0;
  spawner.ufoAge=null;
  renderer.render(state);
  assert.equal(draws.length,0);
});

test("cloud tail wake dips only after the actual trailing contour passes the owl", () => {
  const owl = { x: 140, y: 300 };
  const speed = 300;
  const bands = [{ x: 55, y: 0, w: 34, h: 190 }, { x: 65, y: 0, w: 24, h: 180 }];
  const snapshot = JSON.stringify(bands);
  const peak = cloudTailDipGeometry(bands, owl, speed);
  assert.ok(peak);
  assert.ok(peak.dipY > owl.y, "peak wake crosses owl elevation");
  assert.ok(peak.x <= owl.x - OWL.RENDER_W/2 - 4, "stays behind the sprite");
  assert.ok(peak.alpha <= .24);
  assert.equal(cloudTailDipGeometry([{x: 120,y: 0,w: 30,h: 190}], owl, speed), null);
  assert.equal(cloudTailDipGeometry([{x: 110,y: 0,w: 30,h: 190}], owl, speed), null);
  assert.equal(cloudTailDipGeometry([{x: 0,y: 0,w: 20,h: 190}], owl, speed), null);
  assert.equal(cloudTailDipGeometry(bands, owl, speed, true), null);
  assert.equal(cloudTailDipGeometry([], owl, speed), null);
  assert.equal(JSON.stringify(bands), snapshot, "no collision geometry mutation");
});
