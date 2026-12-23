// Player-controlled safe launch; no timer can start a round.
export const ROUND_READY_LABEL = "Tap to fly";

// Fixed-step impact transition: freeze, fade out, reset under black, reveal.
export const ROUND_IMPACT_HOLD = 0.30;
export const ROUND_FADE_OUT = 0.25;
export const ROUND_REVEAL_SECONDS = 0.20;
export function roundImpactAt(elapsed) {
  const t = Math.max(0, elapsed);
  const fade = Math.max(0, Math.min(1, (t - ROUND_IMPACT_HOLD) / ROUND_FADE_OUT));
  return { fade, restart: t + 1e-9 >= ROUND_IMPACT_HOLD + ROUND_FADE_OUT };
}

// Capture replaces the normal impact fade only for an active tractor beam.
// All timings use the existing fixed-step clock, not wall-clock time.
export const UFO_PULL_SECONDS = 0.50;
export const UFO_TRANSIT_SECONDS = 0.28;
export const UFO_RELEASE_SECONDS = 0.65;
export const UFO_DEPART_SECONDS = 0.24;

const ufoEase = p => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };
const ufoMix = (a, b, p) => a + (b - a) * p;

export function ufoCaptureAt(capture, elapsed) {
  const { encounter, fromX, fromY, startX, startY } = capture;
  const t = Math.max(0, elapsed);
  const transitEnd = UFO_PULL_SECONDS + UFO_TRANSIT_SECONDS;
  const releaseEnd = transitEnd + UFO_RELEASE_SECONDS;
  const end = releaseEnd + UFO_DEPART_SECONDS;
  const reset = t + 1e-9 >= transitEnd;
  const done = t + 1e-9 >= end;
  const base = { ...encounter, frame: Math.floor(t * 8) % 4 };
  if (t < UFO_PULL_SECONDS) {
    const p = ufoEase(t / UFO_PULL_SECONDS);
    return { reset, done, ship: { ...base, phase: "beam" },
      owl: { x: ufoMix(fromX, encounter.x, p), y: ufoMix(fromY, encounter.top, p),
        scale: 1 - 0.82 * p, frame: Math.min(3, Math.floor(t / UFO_PULL_SECONDS * 4)) } };
  }
  if (!reset) {
    const p = ufoEase((t - UFO_PULL_SECONDS) / UFO_TRANSIT_SECONDS);
    return { reset, done, ship: { ...base, x: ufoMix(encounter.x, startX, p), phase: "patrol" }, owl: null };
  }
  if (t < releaseEnd) {
    const q = Math.max(0, (t - transitEnd) / UFO_RELEASE_SECONDS);
    const p = ufoEase(q);
    return { reset, done, ship: { ...base, x: startX, bottom: startY + 18, phase: "beam" },
      owl: { x: startX, y: ufoMix(encounter.top, startY, p),
        scale: 0.18 + 0.82 * p, frame: 4 + Math.min(3, Math.floor(q * 4)) } };
  }
  const p = ufoEase((t - releaseEnd) / UFO_DEPART_SECONDS);
  return { reset, done, ship: { ...base, x: startX, top: ufoMix(encounter.top, -16, p), phase: "patrol" },
    owl: { x: startX, y: startY, scale: 1, frame: 7 } };
}
