// Which way a subway leg runs: the MTA headsign (final stop) of trips that serve the leg's stops in order.
// subwayPatterns.json is generated from the MTA static feed (trips.txt + stop_times.txt) on 2026-11-30:
// { route_id: [[headsign, "parent station ids in stop order"], ...] }. Loaded lazily so it stays out of the main bundle.
let patterns;
export function loadPatterns() {
  patterns ||= import('./subwayPatterns.json').then(module => module.default).catch(() => ({}));
  return patterns;
}

function inOrder(sequence, ids) {
  let at = -1;
  for (const id of ids) {
    at = sequence.indexOf(id, at + 1);
    if (at < 0) return false;
  }
  return true;
}

// Headsigns of every trip pattern that serves the leg; more than one means any of those trains works.
export function legHeadsigns(all, leg) {
  const stops = Array.isArray(leg.stop_ids) && leg.stop_ids.length > 1 ? leg.stop_ids : [leg.from?.id, leg.to?.id].filter(Boolean);
  if (stops.length < 2) return [];
  const found = [];
  for (const [headsign, sequence] of all?.[leg.route_id] || []) {
    if (!found.includes(headsign) && inOrder(sequence.split(' '), stops)) found.push(headsign);
  }
  return found;
}
