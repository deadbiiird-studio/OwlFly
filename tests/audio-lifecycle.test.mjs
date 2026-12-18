import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AudioBank, BrandIntroSound, makeBrandIntroWave } from "../src/core/audio.js";
import { MusicLoop } from "../src/core/music.js";

test("backgrounding blocks SFX, stops queued voices and pauses every fallback", async () => {
  const bank = Object.create(AudioBank.prototype);
  let pauses = 0, stops = 0, disconnects = 0, suspends = 0, resumes = 0;
  Object.assign(bank, {
    _active: true, _muted: false, _mix: { master: 0.7, sfx: 1 },
    _gainMaster: { gain: { value: 0.7 } }, _gainSfx: null,
    _ctx: { state: "running", suspend: async () => { suspends++; }, resume: async () => { resumes++; } },
    _pools: { jump: [{ pause: () => { pauses++; }, currentTime: 3 }] },
    _voices: new Set([{ stop: () => { stops++; }, disconnect: () => { disconnects++; } }])
  });
  bank.setActive(false);
  assert.equal(bank._gainMaster.gain.value, 0);
  assert.equal(bank._voices.size, 0);
  assert.equal(bank._pools.jump[0].currentTime, 0);
  assert.deepEqual([pauses, stops, disconnects, suspends], [1,1,1,1]);
  bank.play("jump");
  assert.equal(bank.playCountdownTone(3), false);
  await bank.prime();
  assert.equal(resumes, 0);
  bank.setMuted(true);
  bank.setActive(true);
  assert.equal(bank._gainMaster.gain.value, 0);
  bank.setMuted(false);
  assert.equal(bank._gainMaster.gain.value, 0.7);
});

test("in-flight WebAudio activation cannot leave audio running in background", async () => {
  let finishResume, suspends = 0;
  const bank = Object.create(AudioBank.prototype);
  Object.assign(bank, {
    _active: true, _muted: false, _mix: { master: 1, sfx: 1 },
    _pools: {}, _voices: new Set(), _gainMaster: { gain: { value: 1 } },
    _ctx: { state: "suspended", resume: () => new Promise(r => { finishResume = r; }),
      suspend: async () => { suspends++; } }
  });
  const priming = bank.prime();
  bank.setActive(false);
  finishResume();
  await priming;
  assert.equal(suspends, 2);
  assert.equal(bank._gainMaster.gain.value, 0);
});

test("music stop clears scheduler and all previously scheduled voices", () => {
  const previous = globalThis.window;
  let intervals = 0, clears = 0, stops = 0;
  globalThis.window = { setInterval: () => ++intervals, clearInterval: () => { clears++; } };
  try {
    const music = new MusicLoop({ ctx: { state: "running", currentTime: 1 }, destination: {} });
    music.attach = () => {};
    music.setTheme = () => {};
    music._applyGain = () => {};
    music.start();
    music.start();
    assert.equal(intervals, 1);
    music._voices.add({ stop: () => { stops++; }, disconnect: () => {} });
    music.stop();
    music.stop();
    assert.equal(clears, 1);
    assert.equal(stops, 1);
    assert.equal(music._voices.size, 0);
    music.start();
    assert.equal(intervals, 2);
    music.stop();
    music._ctx.state = "suspended";
    music.start();
    assert.equal(intervals, 2);
  } finally { globalThis.window = previous; }
});

test("brand cue is a deterministic 1.1 second offline PCM wave", () => {
  const a = new Uint8Array(makeBrandIntroWave());
  const b = new Uint8Array(makeBrandIntroWave());
  assert.deepEqual(a, b);
  assert.equal(a.length, 44 + Math.round(24000 * 1.1) * 2);
  const header = new DataView(a.buffer);
  assert.equal(header.getUint32(24, true), 24000);
  assert.equal(header.getUint16(34, true), 16);
  assert.ok(a.slice(44).some(v => v !== 0));
});

test("retained glass cue has independent silent gaps", () => {
  const wave = new DataView(makeBrandIntroWave());
  const sample = i => wave.getInt16(44 + 2 * i, true) / 32768;
  const peak = (from, to) => {
    let max = 0;
    for (let i = Math.round(from * 24000); i < Math.round(to * 24000); i++) max = Math.max(max, Math.abs(sample(i)));
    return max;
  };
  for (const start of [0.04, 0.25, 0.46]) {
    assert.ok(peak(start, start + 0.15) > 0.15);
    assert.ok(peak(start, start + 0.15) < 0.8);
  }
  for (const [from, to] of [[0, 0.04], [0.22, 0.25], [0.43, 0.46], [0.76, 1.1]]) {
    assert.equal(peak(from, to), 0);
  }
 });

test("brand sound anchors the reveal to playback only once", () => {
  let starts = 0;
  const media = { play: () => Promise.resolve(), pause() {}, removeAttribute() {}, load() {} };
  const cue = new BrandIntroSound({ createMedia: () => media, createURL: () => "blob:test", revokeURL() {} });
  assert.equal(cue.play({}, () => { starts++; }), true);
  assert.equal(starts, 0);
  const playing = media.onplaying;
  playing();
  assert.equal(starts, 1);
  assert.equal(media.onplaying, null);
  cue.stop();
  playing();
  assert.equal(starts, 1);
});

test("intro is automatic, with no skip control in source or production bundle", () => {
  for (const file of ["../src/app/boot.js", "../web/game.js"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /brandSkip|Skip intro|bindOverlayButton\(intro\.querySelector/);
    assert.match(source, /setTimeout\(finishIntro, reduced \? 1200 : 4400\)/);
    assert.doesNotMatch(source, /introSound\.play\(/);
    assert.match(source, /bindOverlayButton\(resumePanel\.querySelector/);
  }
  const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /\.brandSkip/);
});

test("brand cue plays once, respects settings, and stops immediately", () => {
  let plays = 0, pauses = 0, loads = 0, revoked = 0;
  const media = { play: () => { plays++; return Promise.resolve(); }, pause: () => { pauses++; }, removeAttribute() {}, load: () => { loads++; } };
  const opts = { createMedia: () => media, createURL: () => "blob:test", revokeURL: () => { revoked++; } };
  const cue = new BrandIntroSound(opts);
  assert.equal(cue.play({ muted: false, audio: { master: 0.5, sfx: 0.5 } }), true);
  assert.equal(media.volume, 0.1625);
  assert.equal(cue.play({}), false);
  cue.stop(); cue.stop();
  assert.deepEqual([plays, pauses, loads, revoked], [1, 1, 1, 1]);
  assert.equal(cue.play({}), false);
  assert.equal(new BrandIntroSound(opts).play({ muted: true }), false);
  assert.equal(new BrandIntroSound(opts).play({ audio: { sfx: 0 } }), false);
  assert.equal(plays, 1);
});

test("autoplay rejection releases the intro sound without retries", async () => {
  let released = 0;
  const cue = new BrandIntroSound({
    createMedia: () => ({ play: () => Promise.reject(new Error("autoplay blocked")), pause() {}, removeAttribute() {}, load() {} }),
    createURL: () => "blob:test", revokeURL: () => { released++; }
  });
  assert.equal(cue.play({}), true);
  await Promise.resolve();
  assert.equal(released, 1);
  assert.equal(cue.play({}), false);
});

test("gameplay SFX preserve music headroom and apply user gains once in both paths", () => {
  let voice = null, plays = 0;
  const media = { paused: true, volume: 1, play() { plays++; } };
  const src = { playbackRate: {}, connect: gain => gain, start() {} };
  const bank = Object.create(AudioBank.prototype);
  Object.assign(bank, {
    _active: true, _muted: false, _mix: { master: .8, sfx: .6, flap: .75 },
    _gainSfx: { gain: { value: .6 } }, _gainMaster: { gain: { value: .8 } },
    _buffers: new Map([["jump", {}]]), _voices: new Set(), _pools: { jump: [media] },
    _ctx: { state: "running", createBufferSource: () => src,
      createGain: () => (voice = { gain: {}, connect() {} }) }
  });
  bank.play("jump");
  assert.equal(voice.gain.value, .25 * .75);
  const expected = voice.gain.value * .8 * .6;
  bank._ctx.state = "suspended";
  bank.play("jump");
  assert.equal(plays, 1);
  assert.ok(Math.abs(media.volume - expected) < 1e-9);
  bank._mix.sfx = 0;
  bank.play("jump");
  assert.equal(plays, 1);
  bank._mix.sfx = .6;
  Object.defineProperty(media, "volume", { get: () => 1, set() {} });
  bank.play("jump");
  assert.equal(plays, 1, "ignore media fallback that cannot honor headroom");
});
