// Player-controlled safe launch; no timer can start a round.
export const ROUND_READY_LABEL = "Tap to start";

// Fixed-step impact transition: freeze, fade out, reset under black, reveal.
export const ROUND_IMPACT_HOLD = 0.30;
export const ROUND_FADE_OUT = 0.25;
export const ROUND_REVEAL_SECONDS = 0.20;
export function roundImpactAt(elapsed) {
  const t = Math.max(0, elapsed);
  const fade = Math.max(0, Math.min(1, (t - ROUND_IMPACT_HOLD) / ROUND_FADE_OUT));
  return { fade, restart: t + 1e-9 >= ROUND_IMPACT_HOLD + ROUND_FADE_OUT };
}
