// The earlier PR #38 authored vocabulary, reconciled onto Journey only.
// 1-based sprite IDs match the shipped PNGs; size indices select real geometry.
export const SKYWEAVE_CLASSES = Object.freeze(["tiny", "small", "medium", "large", "massive"]);
export const SKYWEAVE_PRESETS = Object.freeze([
  { buildingH: 190, buildingW: 100, cloudW: 86, cloudH: 72, clouds: 1 },
  { buildingH: 250, buildingW: 138, cloudW: 112, cloudH: 98, clouds: 1 },
  { buildingH: 330, buildingW: 180, cloudW: 148, cloudH: 128, clouds: 2 },
  { buildingH: 410, buildingW: 228, cloudW: 180, cloudH: 148, clouds: 2 },
  { buildingH: 510, buildingW: 278, cloudW: 218, cloudH: 175, clouds: 3 },
].map(Object.freeze));

export const SKYWEAVE_MANEUVERS = Object.freeze(["overpass", "ceiling", "ufo"]);

export function skyweaveDescriptor(tuple) {
  if (tuple.length === 4) return null; // preserve the exact first two route versions
  const [, , , id, buildingSprite, buildingSize, cloudSprite, cloudSize, drift, maneuver] = tuple;
  if (![9, 10].includes(tuple.length) || (tuple.length === 10 && (!SKYWEAVE_MANEUVERS.includes(maneuver) || drift !== null)) || !Number.isInteger(buildingSprite) || buildingSprite < 1 || buildingSprite > 13 ||
      !Number.isInteger(cloudSprite) || cloudSprite < 1 || cloudSprite > 6 ||
      !SKYWEAVE_PRESETS[buildingSize] || !Number.isInteger(buildingSize) ||
      !SKYWEAVE_PRESETS[cloudSize] || !Number.isInteger(cloudSize) ||
      (drift !== null && (!Number.isFinite(drift) || Math.abs(drift) > 46))) {
    throw new Error("Invalid SkyWeave formation " + id);
  }
  return { buildingSprite: buildingSprite - 1, buildingSize, cloudSprite: cloudSprite - 1, cloudSize, drift, ...(maneuver ? {maneuver} : {}) };
}
