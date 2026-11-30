// Station complexes: GTFS parent stations linked by MTA in-complex transfers (transfers.txt,
// from_stop_id != to_stop_id). Generated from the MTA static subway feed on 2026-11-30.
// The first id of each group is the primary one used for the merged station.
export const COMPLEXES = [
  ["132", "D19", "L02"],
  ["222", "415"],
  ["229", "418", "A38", "M22"],
  ["235", "R31", "D24"],
  ["239", "S04"],
  ["254", "L26"],
  ["630", "F11"],
  ["631", "723", "901"],
  ["635", "R20", "L03"],
  ["639", "R23", "M20", "Q01"],
  ["640", "M21"],
  ["718", "R09"],
  ["A09", "112"],
  ["A12", "D13"],
  ["A24", "125"],
  ["A31", "L01"],
  ["A41", "R29"],
  ["A45", "S01"],
  ["A51", "J27", "L22"],
  ["B08", "629", "R11"],
  ["B16", "N04"],
  ["D11", "414"],
  ["D16", "724"],
  ["D17", "R17"],
  ["D20", "A32"],
  ["D21", "637"],
  ["F09", "719", "G22"],
  ["G14", "710"],
  ["G29", "L10"],
  ["L17", "M08"],
  ["M18", "F15"],
  ["R16", "127", "A27", "725", "902"],
  ["R25", "228", "A36", "E01"],
  ["R28", "232", "423"],
  ["R33", "F23"],
];

const byId = new Map();
for (const group of COMPLEXES) for (const id of group) byId.set(id, group);

// All parent-station ids in the complex of `id` (just [id] when it is not part of one).
export function complexIds(id) { return byId.get(id) || [id]; }
export function primaryId(id) { return complexIds(id)[0]; }

// Merge stations of the same complex into one entry: primary id, every distinct name joined with " / ",
// all lines, and `memberIds` for fetching arrivals and equipment of every platform.
export function mergeComplexes(stations) {
  const merged = new Map();
  const order = [];
  for (const station of stations) {
    const key = primaryId(station.id);
    const current = merged.get(key);
    if (!current) { merged.set(key, { ...station, routes: [...(station.routes || [])], memberIds: [station.id], names: [[station.id, station.name]] }); order.push(key); continue; }
    current.memberIds.push(station.id);
    current.names.push([station.id, station.name]);
    for (const route of station.routes || []) if (!current.routes.includes(route)) current.routes.push(route);
    if (station.id === key) Object.assign(current, { id: station.id, latitude: station.latitude, longitude: station.longitude });
  }
  return order.map(key => {
    const { names, ...station } = merged.get(key);
    const ids = complexIds(key);
    const ordered = names.sort((a, b) => ids.indexOf(a[0]) - ids.indexOf(b[0])).map(([, name]) => name);
    return { ...station, id: key, name: [...new Set(ordered)].join(' / ') };
  });
}
