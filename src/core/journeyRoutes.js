// Versioned, deterministic route drafts. Distances are game units, not GPS.
export const JOURNEY_UNITS_PER_M = 20;
export const JOURNEY_ROUTES = Object.freeze([
  Object.freeze({
    id: "first-light", version: 1, name: "First Light", region: "San Antonio",
    distanceM: 120, speed: 245,
    encounters: Object.freeze([
      [8, 265, 268, 101], [28, 275, 268, 102],
      [48, 260, 268, 103], [68, 270, 268, 104],
    ].map(Object.freeze)),
  }),
  Object.freeze({
    id: "rooftop-rhythm", version: 1, name: "Rooftop Rhythm", region: "San Antonio",
    distanceM: 180, speed: 245,
    encounters: Object.freeze([
      [8, 265, 250, 201], [28, 285, 250, 202], [48, 255, 250, 203],
      [68, 280, 250, 204], [88, 255, 250, 205], [108, 275, 250, 206],
      [128, 265, 250, 207],
    ].map(Object.freeze)),
  }),
]);

export function getJourneyRoute(id) {
  return JOURNEY_ROUTES.find(route => route.id === id) ?? null;
}
