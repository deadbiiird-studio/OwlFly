import test from "node:test";
import assert from "node:assert/strict";
import { Input, AUTO_FLAP_INTERVAL } from "../src/engine/input.js";
import { Owl } from "../src/engine/entities/owl.js";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { roundImpactAt, ROUND_REVEAL_SECONDS } from "../src/engine/countdown.js";
import { AudioBank } from "../src/core/audio.js";

function setup() {
  const listeners = new Map();
  const win = {
    addEventListener(k, fn) { listeners.set("window:" + k, fn); },
    removeEventListener() {},
  };
  const canvas = {
    addEventListener(k, fn) { listeners.set("canvas:" + k, fn); },
    removeEventListener() {},
    setPointerCapture() {},
  };
  const before = globalThis.window;
  globalThis.window = win;
  const input = new Input(canvas);
  return {
    input,
    emit(where, type, e = {}) {
      listeners.get(where + ":" + type)?.({ preventDefault() {}, ...e });
    },
    restore() {
      input.dispose();
      if (before === undefined) delete globalThis.window;
      else globalThis.window = before;
    },
  };
}

test("tap initiates a flap; hold repeats; release stops", () => {
  const h = setup();
  try {
    h.emit("canvas", "pointerdown", { pointerId: 7, pointerType: "touch" });
    assert.equal(h.input.consumeFlap(1 / 60), true);
    let repeats = 0;
    for (let i = 0; i < 60; i++) if (h.input.consumeFlap(1 / 60)) repeats++;
    assert.ok(repeats >= 4 && repeats <= 6, "hold cadence should remain bounded");
    h.emit("window", "pointerup", { pointerId: 7 });
    for (let i = 0; i < 30; i++) assert.equal(h.input.consumeFlap(1 / 60), false);
  } finally { h.restore(); }
});

test("held touch before ready cannot silently launch", () => {
  const h = setup();
  try {
    h.emit("canvas", "pointerdown", { pointerId: 4, pointerType: "touch" });
    h.input.requireFreshPress();
    for (let i = 0; i < 30; i++) assert.equal(h.input.consumeFlap(1 / 60), false);
    h.emit("window", "pointerup", { pointerId: 4 });
    h.emit("canvas", "pointerdown", { pointerId: 5, pointerType: "touch" });
    assert.equal(h.input.consumeFlap(1 / 60), true);
  } finally { h.restore(); }
});

test("keyboard repeat is bounded and blur cancels hold", () => {
  const h = setup();
  try {
    h.emit("window", "keydown", { code: "Space", repeat: false });
    h.emit("window", "keydown", { code: "Space", repeat: true });
    assert.equal(h.input.consumeFlap(1 / 60), true);
    assert.equal(h.input.consumeFlap(1 / 60), false);
    h.emit("window", "blur");
    for (let i = 0; i < 30; i++) assert.equal(h.input.consumeFlap(1 / 60), false);
  } finally { h.restore(); }
});

// Execute the actual app step and ready/reset functions, with real Input and Owl.
const bootSource = readFileSync(new URL("../src/app/boot.js", import.meta.url), "utf8");
function readyHarness(h) {
  const owl = new Owl();
  const state = { mode: "menu", paused: false, roundFade: 0, revealRemaining: 0, invulnTimer: 0 };
  let progress = 0, sounds = 0;
  const context = vm.createContext({
    input: h.input, owl, state, foreground: true, needsResume: false,
    hardResetRun() { owl.reset(); state.paused = false; state.invulnTimer = 0; },
    scoring: { reset() {}, best: 0 },
    uiMenu: { hide() {} }, uiJourney: { hide() {} }, uiOver: { hide() {} },
    uiHud: { show() {}, setScore() {} },
    settings: {}, runEarned: [], runUnlockedThemes: [],
    ROUND_REVEAL_SECONDS, roundImpactAt,
    applyMusicState() {},
    loop: { setPaused() {} },
    playSfx() { sounds++; },
    handleProgress() { progress++; },
  });
  vm.runInContext(
    bootSource.slice(bootSource.indexOf("  function beginReady("), bootSource.indexOf("  let menuOptions")) +
    bootSource.slice(bootSource.indexOf("  function performFlap("), bootSource.indexOf('    if (state.mode !== "playing")', bootSource.indexOf("  function step("))) +
    "\n}",
    context
  );
  return { owl, state, begin: context.beginReady, step: context.step, progress: () => progress, sounds: () => sounds };
}
const touch = (h, pointerId) => h.emit("canvas", "pointerdown", { pointerId, pointerType: "touch" });
const release = (h, pointerId) => h.emit("window", "pointerup", { pointerId });

test("ready waits indefinitely with visible animation and no physics or score until a fresh tap", () => {
  const h = setup();
  try {
    const game = readyHarness(h);
    touch(h, 1); // Simulate a press carried over from the menu.
    game.begin(false);
    const y = game.owl.y;
    for (let i = 0; i < 1800; i++) game.step(1 / 60);
    assert.equal(game.state.mode, "ready");
    assert.equal(game.owl.y, y);
    assert.equal(game.owl.vy, 0);
    assert.ok(game.owl.animT > 29);
    assert.equal(game.progress(), 0);
    assert.equal(game.sounds(), 0);
    release(h, 1);
    touch(h, 2);
    game.step(1 / 60);
    assert.equal(game.state.mode, "playing");
    assert.ok(game.owl.vy < 0);
    assert.equal(game.progress(), 1);
    assert.equal(game.sounds(), 1);
    assert.equal(h.input.consumeFlap(1 / 60), false, "launch tap flaps exactly once");
    let repeats = 0;
    for (let i = 0; i < 60; i++) if (h.input.consumeFlap(1 / 60)) repeats++;
    assert.ok(repeats >= 4 && repeats <= 6, "launch hold continues normal controls");
  } finally { h.restore(); }
});

test("collision returns to ready, ignores presses through fade, and waits for a new tap", () => {
  const h = setup();
  try {
    const game = readyHarness(h);
    game.state.mode = "crash";
    game.state.impactElapsed = 0;
    for (let i = 0; i < 33; i++) game.step(1 / 60);
    assert.equal(game.state.mode, "ready");
    touch(h, 3);
    for (let i = 0; i < 600; i++) game.step(1 / 60);
    assert.equal(game.state.roundFade, 0);
    assert.equal(game.state.mode, "ready");
    assert.equal(game.progress(), 0);
    release(h, 3);
    h.emit("window", "keydown", { code: "Space" });
    game.step(1 / 60);
    assert.equal(game.state.mode, "playing");
    assert.equal(game.progress(), 1);
  } finally { h.restore(); }
});

test("single flap immediately lifts and cycles all three owl frames", () => {
  const owl = new Owl();
  owl.flap();
  assert.ok(owl.vy < 0);
  const frames = new Set([owl.wingFrameIndex]);
  for (let i = 0; i < 12; i++) {
    owl.update(1 / 60);
    if (owl.wingFrameIndex !== null) frames.add(owl.wingFrameIndex);
  }
  assert.deepEqual([...frames].sort(), [0, 1, 2]);
});

test("audio retries a suspended or interrupted context on later start gestures", async () => {
  // Exercise the actual constructor so the lifecycle state is initialized,
  // rather than bypassing it with Object.create(AudioBank.prototype).
  const beforeDocument = globalThis.document;
  const beforeWindow = globalThis.window;
  let audio;
  try {
    globalThis.document = { createElement: () => ({ canPlayType: () => "" }) };
    globalThis.window = { location: { href: "https://owlfly.example/" } };
    audio = new AudioBank({});
  } finally {
    if (beforeDocument === undefined) delete globalThis.document;
    else globalThis.document = beforeDocument;
    if (beforeWindow === undefined) delete globalThis.window;
    else globalThis.window = beforeWindow;
  }
  assert.equal(audio._active, true);
  let resumeCalls = 0;
  const ctx = {
    state: "suspended",
    async resume() {
      resumeCalls++;
      this.state = "running";
    },
  };
  audio._ctx = ctx;
  audio._primed = true;

  await audio.prime();
  assert.equal(resumeCalls, 1);
  assert.equal(ctx.state, "running");

  ctx.state = "interrupted";
  await audio.prime();
  assert.equal(resumeCalls, 2);
  assert.equal(ctx.state, "running");
});
