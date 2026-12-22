import { JOURNEY_ROUTES, getJourneyRoute } from "./journeyRoutes.js";

export const JOURNEY_STORAGE_KEY = "owlfly_journey_v1";

function cleanJourneyProgress(raw) {
  const completed = [];
  // Only accept a consecutive chain of known, version-matched completions.
  if (raw?.version === 1 && Array.isArray(raw.completed)) {
    for (const route of JOURNEY_ROUTES) {
      if (!raw.completed.some(item => item?.stageId === route.id &&
          item.routeVersion === route.version && item.completed === true)) break;
      completed.push({ stageId: route.id, routeVersion: route.version, completed: true });
    }
  }
  return { version: 1, completed };
}

export function loadJourneyProgress(storage) {
  try {
    return cleanJourneyProgress(JSON.parse((storage ?? globalThis.localStorage).getItem(JOURNEY_STORAGE_KEY)));
  } catch {
    return cleanJourneyProgress(null);
  }
}

export function getJourneyStages(progress) {
  const completed = cleanJourneyProgress(progress).completed;
  return JOURNEY_ROUTES.map((route, index) => ({
    route, completed: index < completed.length, unlocked: index <= completed.length,
  }));
}

export function recordJourneyCompletion(progress, receipt, storage) {
  const current = cleanJourneyProgress(progress);
  const route = getJourneyRoute(receipt?.stageId);
  if (!route || receipt.completed !== true || receipt.routeVersion !== route.version ||
      receipt.distanceM !== route.distanceM || receipt.encountersCleared !== route.encounters.length ||
      !getJourneyStages(current).find(stage => stage.route === route)?.unlocked) {
    return { progress: current, saved: false, accepted: false };
  }
  if (!current.completed.some(item => item.stageId === route.id)) {
    current.completed.push({ stageId: route.id, routeVersion: route.version, completed: true });
  }
  try {
    (storage ?? globalThis.localStorage).setItem(JOURNEY_STORAGE_KEY, JSON.stringify(current));
    return { progress: current, saved: true, accepted: true };
  } catch {
    // Keep the unlocked route available for this session even if saving fails.
    return { progress: current, saved: false, accepted: true };
  }
}
