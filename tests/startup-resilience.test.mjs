import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { MenuUI } from "../src/ui/menu.js";

const boot = readFileSync(new URL("../src/app/boot.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");

test("one Fly tap opens one flight selection even when audio activation never settles", async () => {
  // Execute the actual startGame function with controlled lifecycle dependencies.
  const body = boot.slice(boot.indexOf("  let startingGame = false;"), boot.indexOf("  function showFlightSelection("));
  assert.ok(body.includes("async function startGame()"));
  let release, departures = 0, readyEntries = 0, primes = 0;
  const context = vm.createContext({
    foreground: true, needsResume: false, activityEpoch: 1, state: { mode: "menu" },
    prime: () => { primes++; return new Promise(() => {}); },
    uiMenu: { beginDeparture: () => { departures++; return new Promise(r => { release = r; }); } },
    showFlightSelection: () => { readyEntries++; },
    console,
  });
  vm.runInContext(body, context);
  const pending = context.startGame();
  await context.startGame(); // duplicate input is consumed
  assert.equal(primes, 1);
  assert.equal(departures, 1);
  release();
  await pending;
  assert.equal(readyEntries, 1);
});

test("backgrounding during departure cannot start a stale round", async () => {
  const body = boot.slice(boot.indexOf("  let startingGame = false;"), boot.indexOf("  function showFlightSelection("));
  let release, readyEntries = 0;
  const context = vm.createContext({
    foreground: true, needsResume: false, activityEpoch: 1, state: { mode: "menu" },
    prime: async () => {},
    uiMenu: { beginDeparture: () => new Promise(r => { release = r; }) },
    showFlightSelection: () => readyEntries++,
    console,
  });
  vm.runInContext(body, context);
  const pending = context.startGame();
  context.activityEpoch++;
  release();
  await pending;
  assert.equal(readyEntries, 0);
});

test("menu departure immediately disables Fly, ignores unrelated animation events and finishes once", async () => {
  const prev = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    const cls = new Set(["flightReady"]);
    const listeners = new Map(), attrs = new Map();
    const styles = new Map();
    const track = { style: { setProperty: (key, value) => styles.set(key, value) }, classList: { contains: k => cls.has(k) }, addEventListener: (k, f) => listeners.set(k,f), removeEventListener: k => listeners.delete(k) };
    const button = { disabled: false, setAttribute: (k,v) => attrs.set(k,v), removeAttribute: k => attrs.delete(k) };
    const menu = Object.create(MenuUI.prototype);
    menu.el = { clientWidth: 390, classList: { add: k => cls.add(k), remove: k => cls.delete(k) }, querySelector: k => k === "#startBtn" ? button : track };
    let completed = false;
    const p = menu.beginDeparture();
    p.then(() => { completed = true; });
    assert.equal(button.disabled, true);
    assert.equal(styles.get("--menu-return-width"), "390px");
    assert.equal(styles.get("--menu-return-time"), "2000ms");
    assert.equal(attrs.get("aria-busy"), "true");
    assert.equal(menu.beginDeparture(), p);
    listeners.get("animationend")({ target: {}, animationName: "menuOwlReturn" });
    await Promise.resolve();
    assert.equal(completed, false);
    listeners.get("animationend")({ target: track, animationName: "menuOwlReturn" });
    await p;
    assert.equal(completed, true);
    menu.cancelDeparture();
    assert.equal(button.disabled, false);
    assert.equal(attrs.has("aria-busy"), false);
  } finally { globalThis.window = prev; }
});

test("menu without decoded frames skips invisible departure instead of delaying Fly", async () => {
  const prev = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    const menu = Object.create(MenuUI.prototype);
    const track = { classList: { contains: () => false }, removeEventListener() {} };
    menu.el = {
      classList: { add() {}, remove() {} },
      querySelector: selector => selector === "#startBtn" ? null : track,
    };
    await menu.beginDeparture();
    menu.cancelDeparture();
  } finally { globalThis.window = prev; }
});

test("startup keeps network assets authoritative without deleting saved origin data", () => {
  assert.match(boot, /updateViaCache: "none"/);
  assert.match(boot, /registration\.update\(\)/);
  assert.doesNotMatch(boot, /caches\.delete\(/);
  assert.match(css, /menuFlightTrack\.flightReady/);
  assert.match(css, /translate3d\(/);
  const wingFrames = css.slice(css.indexOf("@keyframes menuOwlWings"), css.indexOf("#menu.twilightMenu.menuDeparting"));
  assert.doesNotMatch(wingFrames, /background-image/);
  assert.match(wingFrames, /opacity/);
});

test("failed sprite slots retain their collision profile index", async () => {
  const { Renderer, drawFallbackHazardBands } = await import("../src/render/renderer.js");
  const renderer = Object.create(Renderer.prototype);
  const first = { complete: true, naturalWidth: 50 };
  const third = { complete: true, naturalWidth: 60 };
  renderer.setObstacleSprites({ buildings: [first, null, third], clouds: [null, third] });
  assert.deepEqual(renderer.obstacleSprites.buildings, [first, null, third]);
  assert.deepEqual(renderer.obstacleSprites.clouds, [null, third]);
  const bands = [{ x: 12, y: 30, w: 7, h: 20 }, { x: 19, y: 42, w: 10, h: 8 }];
  const drawn = [];
  const ctx = { save() {}, restore() {}, fillRect: (...args) => drawn.push(args) };
  drawFallbackHazardBands(ctx, bands, "#8b9fbc");
  assert.deepEqual(drawn, bands.map(b => [b.x, b.y, b.w, b.h]));
});

test("gameplay and ready use the menu wing cycle without input resets", async () => {
  const { pickOwlFrame } = await import("../src/render/renderer.js");
  const frames = Array.from({length: 3}, (_, i) => ({ i, complete: true, naturalWidth: 160 }));
  for (const mode of ["playing", "ready"]) {
    for (const [animT, index] of [[0,0],[.149,0],[.15,1],[.3,2],[.45,0],[.6,1]]) {
      assert.equal(pickOwlFrame(frames, { animT, wingFrameIndex: 2 }, 0, false, mode).i, index);
    }
  }
  assert.equal(pickOwlFrame(frames, { animT: .32 }, 0, true, "playing").i, 1);
  assert.equal(pickOwlFrame([null, frames[1], null], { animT: .32 }, 0, false, "playing").i, 1);
  assert.match(css, /menuOwlWings \.45s steps\(1,end\) infinite/);
});
