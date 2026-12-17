import test from "node:test";
import assert from "node:assert/strict";
import { MusicLoop, flightTempo } from "../src/core/music.js";
import { SPAWN } from "../src/core/constants.js";

test("flight rhythm has two beats and four eighth notes per nominal obstacle interval", () => {
  const music = new MusicLoop();
  assert.equal(music._secPerStep(), 30 / 104);
  music.setArrangement("flight");
  for (const interval of [SPAWN.BASE_INTERVAL, 1.17, SPAWN.MIN_INTERVAL]) {
    music.setFlightInterval(interval);
    assert.ok(Math.abs(music._secPerStep() * 4 - interval) < 1e-9);
  }
  assert.ok(flightTempo(SPAWN.MIN_INTERVAL) > flightTempo(SPAWN.BASE_INTERVAL));
  assert.equal(flightTempo(NaN), flightTempo(SPAWN.BASE_INTERVAL));
  music.setArrangement("menu");
  assert.equal(music._secPerStep(), 30 / 104);
});

test("flight has a distinct arrangement with strong percussion and eighth-note bass; menu stays intact", () => {
  const music = new MusicLoop();
  let notes = [], noise = [], kicks = [];
  music._note = v => notes.push(v);
  music._noise = v => noise.push(v);
  music._kick = (...v) => kicks.push(v);
  for (let s=0; s<8; s++) music._scheduleStep(s, s);
  assert.equal(kicks.length, 0);
  assert.equal(noise.length, 4);
  assert.equal(notes.filter(n => n.type === "triangle").length, 4);
  const menuMelody = notes.filter(n => n.type === "square").map(n => n.midi);
  notes = []; noise = []; kicks = [];
  music.setArrangement("flight");
  for (let s=0; s<8; s++) music._scheduleStep(s, s);
  assert.equal(kicks.length, 4);
  assert.equal(noise.length, 11);
  assert.equal(notes.filter(n => n.type === "triangle").length, 8);
  const flightMelody = notes.filter(n => n.type === "sawtooth").map(n => n.midi);
  assert.ok(flightMelody.length > 0);
  assert.notDeepEqual(flightMelody.map(n => n % 12), menuMelody.map(n => n % 12));
  assert.ok(notes.some(n => n.type === "sine"));
});

test("switching arrangements cancels pending voices without restarting on interval updates", () => {
  const music = new MusicLoop();
  let stops = 0;
  music.stop = () => stops++;
  music.setArrangement("menu");
  music.setArrangement("flight");
  music.setArrangement("flight");
  music.setFlightInterval(1.12);
  music.setFlightInterval(1.02);
  assert.equal(stops, 1);
  music.setArrangement("menu");
  assert.equal(stops, 2);
});
