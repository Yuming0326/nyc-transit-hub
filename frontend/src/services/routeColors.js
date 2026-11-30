import { lineLabel } from './lines';

// Official MTA line colors, matching the `.route[data-route=…]` bullets in styles.css.
const GROUPS = [
  [['A', 'C', 'E', 'SI', 'SIR'], '#0039a6'],
  [['B', 'D', 'F', 'FX', 'M'], '#ff6319'],
  [['G'], '#6cbe45'],
  [['J', 'Z'], '#996633'],
  [['L'], '#a7a9ac'],
  [['N', 'Q', 'R', 'W'], '#fccc0a'],
  [['1', '2', '3'], '#ee352e'],
  [['4', '5', '6', '5X', '6X'], '#00933c'],
  [['7', '7X'], '#b933ad'],
  [['GS', 'FS', 'H', 'S'], '#808183'],
];
const COLORS = new Map(GROUPS.flatMap(([routes, color]) => routes.map(route => [route, color])));
export const BUS_COLOR = '#1f5fa8';

export function routeColor(routeId, mode = 'subway') {
  if (mode === 'bus') return BUS_COLOR;
  return COLORS.get(String(routeId || '').toUpperCase()) || '#52636d';
}

// Express variants (FX = diamond F, 6X, 7X) are shown as their plain line, via the shared helper in lines.js.
export const lineOf = routeId => lineLabel(String(routeId || ''));

// "MTA NYCT_B63" -> "B63"; subway ids are already short.
export const busShortName = routeId => String(routeId || '').split('_').pop();

// Bus route families by the short-name prefix MTA uses.
export const BUS_GROUPS = [
  ['manhattan', /^M\d/],
  ['bronx', /^BX\d/i],
  ['brooklyn', /^B\d/],
  ['queens', /^Q\d/],
  ['statenIsland', /^S\d/],
  ['express', /^(BM|BXM|QM|SIM|X)\d/i],
];
export function busGroup(shortName) {
  const name = String(shortName || '');
  return BUS_GROUPS.find(([, pattern]) => pattern.test(name))?.[0] || 'other';
}
