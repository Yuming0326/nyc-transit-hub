import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithEsbuild } from 'vite';

async function component(name) {
  const source = await readFile(new URL(`../src/components/${name}.jsx`, import.meta.url), 'utf8');
  const { code } = await transformWithEsbuild(source.replace(/^import .*;\n/gm, '').replace('export default function', 'function'), `${name}.jsx`, { loader: 'jsx' });
  const context = vm.createContext({ React });
  vm.runInContext(code + `\nglobalThis.component = ${name};`, context);
  return context.component;
}
const ArrivalBoard = await component('ArrivalBoard');
const ServiceAlerts = await component('ServiceAlerts');
const hookSource = (await readFile(new URL('../src/hooks/useStationData.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace('export function', 'function');

function mount() {
  const state = [], refs = [];
  let cursor = 0, refCursor = 0, cleanup, started = false, result;
  const calls = [];
  const response = { kind: 'empty' };
  const context = vm.createContext({ AbortController, AbortSignal, Date,
    setTimeout: () => 1, clearTimeout() {},
    useState(initial) { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }]; },
    useRef(initial) { const i = refCursor++; return refs[i] ??= { current: initial }; },
    useEffect(fn) { if (!started) { started = true; cleanup = fn(); } },
    api: async path => {
      calls.push(path);
      if (response.kind === 'error') throw new Error('Controlled upstream failure');
      const arrivals = response.kind === 'populated' ? [{ id: 'mock-train', route_id: 'R', destination: 'Controlled destination', direction: 'North', arrival_time: '2099-01-01T00:00:00Z' }] : [];
      const alerts = response.kind === 'populated' ? [{ id: 'mock-alert', header: 'Controlled alert', description: 'Fixture only', route_ids: ['R'] }] : [];
      // Resolve a successful HTTP 200 JSON response, as the API wrapper does.
      return new Response(JSON.stringify(path === '/alerts' ? { source: 'mta', alerts } : { source: 'mta', updated_at: '2026-11-24T17:00:00Z', arrivals }), { status: 200 }).json();
    },
  });
  vm.runInContext(hookSource + '\nglobalThis.hook = useStationData;', context);
  function render() { cursor = refCursor = 0; result = context.hook({ id: 'R20', routes: ['R'] }); return result; }
  async function settle() { for (let i = 0; i < 4; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } }
  const markup = () => renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(ArrivalBoard, { ...result.arrivals, lastRefreshed: result.lastRefreshed, refresh: result.refresh }),
    React.createElement(ServiceAlerts, result.alerts)));
  render();
  return { response, calls, settle, markup, refresh: async () => { await result.refresh(); await settle(); }, dispose: () => cleanup?.() };
}

function assertEmpty(page) {
  const html = page.markup();
  assert.match(html, /No upcoming arrivals\./);
  assert.match(html, /No active service alerts for these routes\./);
  assert.doesNotMatch(html, /role="alert"|class="error"|Controlled destination|Controlled alert|Loading arrivals|Loading service alerts/);
}

test('HTTP 200 empty arrivals and alerts render empty messages without errors on initial load', async () => {
  const page = mount();
  try { await page.settle(); assertEmpty(page); assert.deepEqual(page.calls, ['/stations/R20/arrivals', '/alerts']); }
  finally { page.dispose(); }
});

test('successful empty refresh clears populated results and recovers from errors', async () => {
  const page = mount();
  try {
    await page.settle();
    page.response.kind = 'populated'; await page.refresh();
    assert.match(page.markup(), /Controlled destination/); assert.match(page.markup(), /Controlled alert/);
    page.response.kind = 'empty'; await page.refresh(); assertEmpty(page);
    page.response.kind = 'error'; await page.refresh(); assert.match(page.markup(), /role="alert"/);
    page.response.kind = 'empty'; await page.refresh(); assertEmpty(page);
  } finally { page.dispose(); }
});

test('arrival board shows only the next 10 trains, soonest first, with line filters', () => {
  const arrivals = Array.from({ length: 15 }, (_, index) => ({ id: `t${index}`, route_id: index % 2 ? 'Q' : 'R', destination: `Dest ${14 - index}`, direction: index % 3 ? 'Uptown' : 'Downtown', arrival_time: new Date(Date.UTC(2099, 0, 1, 0, 14 - index)).toISOString() }));
  const html = renderToStaticMarkup(React.createElement(ArrivalBoard, { data: { source: 'mta', arrivals }, error: '', loading: false }));
  assert.equal((html.match(/class="arrival"/g) || []).length, 10);
  assert.match(html, /Showing the next 10 of 15 predicted trains/);
  assert.ok(html.indexOf('Dest 0') < html.indexOf('Dest 9'), 'sorted by arrival time');
  assert.doesNotMatch(html, /Dest 10|Dest 14/);
  assert.match(html, /aria-label="Filter by line"/);
  assert.match(html, /aria-label="Filter by direction"/);
});

test('express variants like FX are shown and filtered as the regular line', () => {
  const arrivals = [{ id: 'a', route_id: 'F', destination: 'Coney Island', direction: 'Downtown', arrival_time: '2099-01-01T00:01:00Z' }, { id: 'b', route_id: 'FX', destination: 'Coney Island', direction: 'Downtown', arrival_time: '2099-01-01T00:02:00Z' }, { id: 'c', route_id: 'A', destination: 'Far Rockaway', direction: 'Downtown', arrival_time: '2099-01-01T00:03:00Z' }];
  const html = renderToStaticMarkup(React.createElement(ArrivalBoard, { data: { source: 'mta', arrivals }, error: '', loading: false }));
  assert.doesNotMatch(html, />FX</);
  assert.equal((html.match(/data-route="F"/g) || []).length, 3, 'two arrivals plus one F filter chip');
  const alerts = renderToStaticMarkup(React.createElement(ServiceAlerts, { data: { alerts: [{ id: 'x', header: 'F delays', route_ids: ['F', 'FX'] }] } }));
  assert.match(alerts, /Routes: F</);
});
