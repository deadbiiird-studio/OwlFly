import fs from "node:fs";
import path from "node:path";
import { runOne } from "./sim.mjs";
import { RNG } from "../../src/core/rng.js";
import { Difficulty } from "../../src/engine/difficulty.js";
import { Spawner } from "../../src/systems/spawner.js";
import { GAME } from "../../src/core/constants.js";

const arg = (key, fallback) => {
  const i = process.argv.indexOf("--" + key);
  return i < 0 ? fallback : process.argv[i + 1];
};
const integer = (key, fallback, min, max) => {
  const n = Number(arg(key, fallback));
  if (!Number.isInteger(n) || n < min || n > max) throw Error("Invalid --" + key);
  return n;
};
const count = integer("seeds", 32, 8, 512);
const time = integer("time", 45, 15, 120);
const output = String(arg("output", "tooling/eval/obstacle-search-results.json"));
const bots = ["center_hold", "humanish_lag", "late_human"];
const baseline = { minShiftFraction: 0, cloudTravel: 0 };
const candidates = [baseline, ...[0, 0.5, 0.75].flatMap(minShiftFraction =>
  [0, 24, 36, 48].filter(cloudTravel => minShiftFraction || cloudTravel)
    .map(cloudTravel => ({ minShiftFraction, cloudTravel })))];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const sequence = (start, n) => Array.from({ length: n }, (_, i) => start + i * 7919);
const train = sequence(1000, count);
const holdout = sequence(10000001, count * 2);
const edges = o => {
  const { top, bottom } = o.getRects();
  return [Math.max(...top.bands.map(b => b.y + b.h)), Math.min(...bottom.bands.map(b => b.y))];
};

function geometry(design, seeds) {
  let minClearance = Infinity, maxClosing = 0, samples = 0, moving = 0, roofSpan = 0;
  for (const seed of seeds.slice(0, 16)) {
    const spawner = new Spawner(new RNG(seed), new Difficulty(), design);
    for (let i = 0; i < 40; i++) spawner.spawnOne();
    const roofs = [];
    for (const o of spawner.active.filter(o => !o.tower)) {
      const [initialCloud, roof] = edges(o);
      const initialClearance = roof - initialCloud;
      roofs.push(roof);
      let moved = false;
      for (let i = 0; i < 150; i++) {
        o.update(GAME.FIXED_DT);
        const [cloud, currentRoof] = edges(o);
        const offset = o.getVisualBounds().top.motionY;
        if (![cloud, currentRoof, offset].every(Number.isFinite) ||
            Math.abs(cloud - initialCloud - offset) > 0.001 ||
            Math.abs(currentRoof - roof) > 0.001 ||
            roof - cloud < Math.min(120, initialClearance) - 0.001)
          return { ok: false, reason: "geometry or bounded clearance violation", seed };
        if (Math.abs(offset) > 1) moved = true;
        minClearance = Math.min(minClearance, roof - cloud);
        maxClosing = Math.max(maxClosing, initialClearance - (roof - cloud));
        samples++;
      }
      if (moved) moving++;
    }
    roofSpan += Math.max(...roofs) - Math.min(...roofs);
  }
  return { ok: true, minClearance, maxClosing, samples, moving, meanRoofSpan: roofSpan / Math.min(16, seeds.length) };
}

function measure(design, seeds) {
  const metrics = {};
  for (const bot of bots) {
    const runs = seeds.map(seed => runOne(seed, { bot, time, design }));
    metrics[bot] = {
      meanScore: mean(runs.map(r => r.score)),
      meanDuration: mean(runs.map(r => r.durationSec)),
      openingSurvival: mean(runs.map(r => Number(r.score >= 4))),
      postOpening: mean(runs.map(r => Number(r.score >= 5))),
      boundaryDeath: mean(runs.map(r => Number(r.death.endsWith("_bound")))),
      runs: runs.map(({ seed, score, durationSec, death }) => ({ seed, score, durationSec, death })),
    };
  }
  return { design, metrics, geometry: geometry(design, seeds) };
}

function rank(candidate, reference) {
  const m = candidate.metrics, b = reference.metrics;
  const human = m.humanish_lag, expert = m.center_hold, novice = m.late_human;
  const relative = (a, base) => a / Math.max(1, base);
  const reduction = 1 - relative(human.meanScore, b.humanish_lag.meanScore);
  const reasons = [];
  if (!candidate.geometry.ok) reasons.push("geometry");
  if (b.humanish_lag.postOpening < 0.15 || b.center_hold.postOpening < 0.25)
    reasons.push("insufficient baseline post-opening exposure");
  if (human.openingSurvival < b.humanish_lag.openingSurvival - 0.10 ||
      novice.openingSurvival < b.late_human.openingSurvival - 0.10) reasons.push("opening regression");
  if (expert.meanScore < b.center_hold.meanScore * 0.85) reasons.push("expert survival regression");
  if (human.meanScore < Math.max(3, b.humanish_lag.meanScore * 0.70)) reasons.push("human playability proxy");
  if (human.postOpening < 0.15 || expert.postOpening < 0.25) reasons.push("insufficient candidate exposure");
  if (bots.some(bot => m[bot].boundaryDeath > b[bot].boundaryDeath + 0.05)) reasons.push("boundary deaths");
  if (candidate.design.cloudTravel > 0 && candidate.geometry.moving === 0) reasons.push("no effective cloud motion");
  // Reward a modest challenge increase, roof variety, and actual bounded movement,
  // not maximizing deaths. These weights are design hypotheses, not human evidence.
  const challenge = 1 - Math.min(1, Math.abs(reduction - 0.15) / 0.30);
  const variety = clamp((candidate.geometry.meanRoofSpan || 0) / 300, 0, 1);
  const motion = clamp((candidate.geometry.maxClosing || 0) / 48, 0, 1);
  const skill = clamp((expert.meanScore - novice.meanScore) / Math.max(1, expert.meanScore), 0, 1);
  return { ...candidate, eligible: reasons.length === 0, reasons, score: 40 * challenge + 25 * variety + 20 * motion + 15 * skill };
}

const reference = measure(baseline, train);
const ranked = [];
for (const design of candidates) {
  const result = rank(design === baseline ? reference : measure(design, train), reference);
  ranked.push(result);
  console.error(JSON.stringify({ design, eligible: result.eligible, score: result.score, reasons: result.reasons }));
}
ranked.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
const baselineRank = ranked.find(c => c.design.minShiftFraction === 0 && c.design.cloudTravel === 0);
const selected = ranked.find(c => c.eligible && c.design.minShiftFraction > 0 && c.design.cloudTravel > 0 && c.score > baselineRank.score);
let validation = null, holdoutBaseline = null;
if (selected) {
  const ref = measure(baseline, holdout);
  holdoutBaseline = rank(ref, ref);
  validation = rank(measure(selected.design, holdout), ref);
}
const winner = selected && validation?.eligible && validation.score > holdoutBaseline.score
  ? selected.design : null;
const report = {
  status: winner ? "candidate_for_human_review" : "no_improvement_verified",
  winner, provisional: selected?.design ?? null,
  trainSeeds: train, holdoutSeeds: holdout, bots, time,
  evaluated: ranked.length, stopReason: "finite grid exhausted",
  ranked, validation, holdoutBaseline,
  caveats: ["Baseline is branch static-weather reference, not exact historical main.",
    "Geometry checks per-pair clearance, not proof of global reachability.",
    "Bots are skill proxies; human phone play and release regression are required.",
    "No runtime config is written by this search."],
};
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ status: report.status, winner, provisional: report.provisional, evaluated: ranked.length, output }, null, 2));
