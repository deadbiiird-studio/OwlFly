import { GAME, OBSTACLE, SPAWN } from "../core/constants.js";
import { ObstaclePair, UFO_PATROL } from "../engine/entities/obstaclePair.js";

export const SKYLINE_DESIGN = Object.freeze({ minShiftFraction: 0.75, cloudTravel: 24, clusterPairs: true });

// Preserve the existing easy injections and tower/open-sky formations.
function isEasySequence(n) {
  const period = SPAWN.EASY_INJECTION_EVERY;
  return n >= period && (n % period) < SPAWN.EASY_INJECTION_COUNT;
}

function towerHeightAt(n) {
  const step = n - SPAWN.TOWER_FIRST_SPAWN;
  return step >= 0 ? SPAWN.TOWER_HEIGHTS[step % SPAWN.TOWER_REPEAT_INTERVAL] ?? null : null;
}

export function clusterRole(n) {
  const slot = (n - 1) % SPAWN.CLUSTER_EVERY;
  if (slot !== 0 && slot !== 1) return null;
  const leader = n - slot;
  if ([leader, leader + 1].some(i => isEasySequence(i) || towerHeightAt(i) !== null) ||
      [leader + 2, leader + 3, leader + 4].some(i => towerHeightAt(i) !== null)) return null;
  return slot === 0 ? "leader" : "follower";
}

export class Spawner {
  constructor(rng, difficulty, design = SKYLINE_DESIGN) {
    this.design = { ...SKYLINE_DESIGN, ...design };
    this.rng = rng;
    this.difficulty = difficulty;

    this.pool = [];
    this.active = [];

    this._spawnTimer = 0;
    this._spawnCount = 0;
    this._easyRemaining = 0;
    this._lastGapCenter = null;
    this._clusterSpeed = null;
    this.ufoAge = null;

    for (let i = 0; i < 8; i++) {
      this.pool.push(new ObstaclePair());
    }
  }

  reset() {
    for (const o of this.active) o.despawn();

    this.active.length = 0;
    this._spawnTimer = 0;
    this._spawnCount = 0;
    this._easyRemaining = 0;
    this._lastGapCenter = null;
    this._clusterSpeed = null;
    this.ufoAge = null;
  }

  update(dt) {
    this._spawnTimer += dt;
    if (this.ufoAge !== null) {
      this.ufoAge += dt;
      if (this.ufoAge >= UFO_PATROL.duration) this.ufoAge = null;
    }

    for (const o of this.active) {
      o.update(dt);
    }

    for (let i = this.active.length - 1; i >= 0; i--) {
      const o = this.active[i];
      if (!o.active) {
        this.active.splice(i, 1);
        this.pool.push(o);
      }
    }

    let interval = this._nextInterval();
    while (this._spawnTimer >= interval) {
      this._spawnTimer -= interval;
      this.spawnOne();
      interval = this._nextInterval();
    }
  }

  _nextInterval() {
    const base = this.difficulty.spawnInterval;
    if (!this.design.clusterPairs) return base;
    const prev = this._spawnCount > 0 ? clusterRole(this._spawnCount) : null;
    if (prev === "leader") return base * SPAWN.CLUSTER_CLOSE_FACTOR;
    if (prev === "follower") return base * SPAWN.CLUSTER_RECOVERY_FACTOR;
    return base;
  }

  spawnOne() {
    this._spawnCount++;

    if (this._spawnCount % (SPAWN.EASY_INJECTION_EVERY ?? 12) === 0) {
      this._easyRemaining = SPAWN.EASY_INJECTION_COUNT ?? 2;
    }

    const isEasy = this._easyRemaining > 0;
    if (isEasy) this._easyRemaining--;

    const inOpening = this._spawnCount <= (SPAWN.OPENING_OBSTACLES ?? 4);

    const role = this.design.clusterPairs ? clusterRole(this._spawnCount) : null;
    let { gap, speed } = this._computeGapAndSpeed({ isEasy, inOpening });
    if (role === "leader") this._clusterSpeed = speed;
    else if (role === "follower" && this._clusterSpeed !== null) speed = this._clusterSpeed;
    else this._clusterSpeed = null;

    const centerBounds = this._computeCenterBounds(gap);
    const normalCenter = this._pickGapCenter(centerBounds, { inOpening, isEasy });
    let center = normalCenter;
    if (role) {
      const { minCenter, maxCenter } = centerBounds;
      const cap = inOpening ? SPAWN.OPENING_CENTER_SHIFT_PX : SPAWN.MAX_CENTER_SHIFT_PX;
      const firstOfPair = this._spawnCount - Number(role === "follower");
      const direction = Math.floor((firstOfPair - 1) / SPAWN.CLUSTER_EVERY) % 2 === 0 ? -1 : 1;
      const from = this._lastGapCenter ?? (minCenter + maxCenter) / 2;
      const shift = role === "leader" ? direction * Math.min(cap, 36) : -direction * cap;
      center = clamp(from + shift, minCenter, maxCenter);
    }
    const towerHeight = towerHeightAt(this._spawnCount);

    const halfGap = gap * 0.5;
    const minTop = OBSTACLE.MIN_TOP;
    const maxTop = GAME.BASE_HEIGHT - OBSTACLE.MIN_BOTTOM - gap;

    const topH = Math.floor(clamp(center - halfGap, minTop, maxTop));
    const variants = this._buildVariants({ inOpening, isEasy });
    const o = this.pool.length ? this.pool.pop() : new ObstaclePair();

    o.spawn({
      x: SPAWN.SPAWN_X ?? (GAME.BASE_WIDTH + 40),
      topH,
      gap,
      speed,
      towerHeight,
      sequenceId: this._spawnCount,
      cloudMotion: !role && towerHeight === null && !inOpening && !isEasy && this.design.cloudTravel > 0
        ? this._pickCloudMotion(center) : "still",
      cloudTravel: this.design.cloudTravel,
      ...variants,
    });

    o.clusterRole = role;
    this._lastGapCenter = o.tower ? o.getGapCenterY() : center;
    this.active.push(o);
    // Start after two cloudless towers have opened the sky. One sweep for
    // the entire formation, never a separate ship for each tower.
    if (towerHeight !== null &&
        (this._spawnCount - SPAWN.TOWER_FIRST_SPAWN) % SPAWN.TOWER_REPEAT_INTERVAL === 2) {
      this.ufoAge = 0;
    }
  }

  _computeGapAndSpeed({ isEasy, inOpening }) {
    let gap = clamp(
      this.difficulty.gap + (isEasy ? (SPAWN.EASY_GAP_BONUS ?? 0) : 0),
      OBSTACLE.MIN_GAP,
      OBSTACLE.MAX_GAP + (SPAWN.EASY_GAP_BONUS ?? 0)
    );

    let speed = clamp(
      this.difficulty.speed - (isEasy ? (SPAWN.EASY_SPEED_PENALTY ?? 0) : 0),
      160,
      OBSTACLE.SPEED_MAX
    );

    if (inOpening) {
      gap = clamp(
        gap + (SPAWN.OPENING_GAP_BONUS ?? 35),
        OBSTACLE.MIN_GAP,
        OBSTACLE.MAX_GAP + (SPAWN.EASY_GAP_BONUS ?? 0)
      );

      speed = clamp(
        speed - (SPAWN.OPENING_SPEED_PENALTY ?? 35),
        160,
        OBSTACLE.SPEED_MAX
      );
    }

    return { gap, speed };
  }

  _computeCenterBounds(gap) {
    const minTop = OBSTACLE.MIN_TOP;
    const maxTop = GAME.BASE_HEIGHT - OBSTACLE.MIN_BOTTOM - gap;
    const halfGap = gap * 0.5;

    let minCenter = minTop + halfGap;
    let maxCenter = maxTop + halfGap;

    const edgeMargin = SPAWN.CENTER_EDGE_MARGIN_PX ?? 28;
    if (maxCenter > minCenter + edgeMargin * 2) {
      minCenter += edgeMargin;
      maxCenter -= edgeMargin;
    }

    return { minCenter, maxCenter };
  }

  _pickGapCenter({ minCenter, maxCenter }, { inOpening, isEasy }) {
    if (this._lastGapCenter == null) {
      return (minCenter + maxCenter) * 0.5;
    }

    const maxShift = SPAWN.MAX_CENTER_SHIFT_PX ?? 90;
    const openingShift = SPAWN.OPENING_CENTER_SHIFT_PX ?? Math.min(55, maxShift);
    const easyShift = SPAWN.EASY_CENTER_SHIFT_PX ?? Math.min(60, maxShift);
    const baseShiftCap = inOpening
      ? openingShift
      : isEasy
      ? easyShift
      : maxShift;

    const step = triangularStep(this.rng, baseShiftCap);
    const fraction = Math.max(0, Math.min(1, this.design.minShiftFraction));
    const skylineStep = !inOpening && !isEasy && step !== 0
      ? Math.sign(step) * Math.max(Math.abs(step), baseShiftCap * fraction)
      : step;
    let center = this._lastGapCenter + skylineStep;

    const spiceChance = inOpening ? 0 : (SPAWN.SPICE_CHANCE ?? 0.04);
    if (this.rng.range(0, 1) < spiceChance) {
      const spiceStrength = SPAWN.SPICE_STRENGTH ?? 0.18;
      center += this.rng.range(-1, 1) * baseShiftCap * spiceStrength;
    }

    const fairnessCap = inOpening
      ? openingShift
      : isEasy
      ? easyShift
      : maxShift;

    center = clamp(
      center,
      this._lastGapCenter - fairnessCap,
      this._lastGapCenter + fairnessCap
    );

    return clamp(center, minCenter, maxCenter);
  }

  _pickCloudMotion(center) {
    // Separate deterministic selection from the existing gameplay RNG stream.
    const hash = Math.sin(center * 12.9898 + this._spawnCount * 78.233) * 43758.5453;
    const modes = ["still", "drift", "surge", "oscillate"];
    return modes[Math.floor((hash - Math.floor(hash)) * modes.length)];
  }

  _buildVariants({ inOpening, isEasy }) {
    const variants = {
      cloudScale: 1,
      tornadoScale: 1,
      tornadoHitboxBonus: 0,
    };

    if (inOpening || isEasy) {
      return variants;
    }

    const surgeEvery = Math.max(0, SPAWN.TORNADO_SURGE_EVERY ?? 0);
    const swellEvery = Math.max(0, SPAWN.CLOUD_SWELL_EVERY ?? 0);

    const isTornadoSurge = surgeEvery > 0 && this._spawnCount % surgeEvery === 0;
    const isCloudSwell =
      !isTornadoSurge && swellEvery > 0 && this._spawnCount % swellEvery === 0;

    if (isTornadoSurge) {
      variants.tornadoScale = this.rng.range(
        OBSTACLE.TORNADO_SURGE_SCALE_MIN,
        OBSTACLE.TORNADO_SURGE_SCALE_MAX
      );
      variants.tornadoHitboxBonus = Math.round(
        this.rng.range(
          OBSTACLE.TORNADO_SURGE_HITBOX_BONUS_MIN,
          OBSTACLE.TORNADO_SURGE_HITBOX_BONUS_MAX
        )
      );
      return variants;
    }

    if (isCloudSwell) {
      variants.cloudScale = this.rng.range(
        OBSTACLE.CLOUD_SWELL_SCALE_MIN,
        OBSTACLE.CLOUD_SWELL_SCALE_MAX
      );
    }

    return variants;
  }
}

function triangularStep(rng, maxShift) {
  const a = rng.range(-1, 1);
  const b = rng.range(-1, 1);
  return ((a + b) * 0.5) * maxShift;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
