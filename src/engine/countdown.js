// Fixed-step safe launch; no physics, collisions, scoring, or spawns before GO.
export const ROUND_COUNTDOWN_SECONDS = 3;
export class RoundCountdown {
  constructor() { this.reset(); }
  reset() { this.remaining = ROUND_COUNTDOWN_SECONDS; this.nextCue = 3; this.finished = false; }
  advance(dt) {
    if (this.finished || dt <= 0) return null;
    this.remaining = Math.max(0, this.remaining - dt);
    const cue = Math.ceil(this.remaining);
    if (cue < this.nextCue) {
      this.nextCue = cue;
      if (cue === 0) this.finished = true;
      return cue;
    }
    return null;
  }
  get label() { return this.finished ? "GO!" : String(Math.ceil(this.remaining)); }
}

// Fixed-step impact transition: freeze, fade out, reset under black, reveal.
export const ROUND_IMPACT_HOLD = 0.30;
export const ROUND_FADE_OUT = 0.25;
export const ROUND_REVEAL_SECONDS = 0.20;
export function roundImpactAt(elapsed) {
  const t = Math.max(0, elapsed);
  const fade = Math.max(0, Math.min(1, (t - ROUND_IMPACT_HOLD) / ROUND_FADE_OUT));
  return { fade, restart: t + 1e-9 >= ROUND_IMPACT_HOLD + ROUND_FADE_OUT };
}
