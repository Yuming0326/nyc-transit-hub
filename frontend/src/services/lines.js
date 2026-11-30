// Express variants (FX = diamond F, 6X, 7X) are shown as the regular line.
export const lineLabel = id => (/^[0-9A-Z]X$/.test(id || '') ? id[0] : id);
export const stationLines = routes => [...new Set((routes || []).map(lineLabel))];
