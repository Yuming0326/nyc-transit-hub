import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { transformWithEsbuild } from 'vite';

const source = await readFile(new URL('../src/pages/HomePage.jsx', import.meta.url), 'utf8');
const { code } = await transformWithEsbuild(source.replace(/^import .*;\n/gm, '').replace('export default function', 'function'), 'HomePage.jsx', { loader: 'jsx' });
const stations = [{ id: 'R20', name: 'Union Square', routes: ['R'] }, { id: 'R21', name: 'NYU', routes: ['R'] }];

function mount(store, options = {}) {
  const state = [], deps = [], cleanup = [], effects = [];
  let cursor = 0, tree, authChanged;
  const user = { uid: 'test-user' };
  const React = { createElement: (type, props, ...children) => ({ type, props: props || {}, children }), Fragment: 'fragment' };
  const api = async (path, request = {}) => {
    if (path === '/health') return { transit_mode: 'live' };
    if (path === '/stations') return { stations };
    if (options.fail) throw new Error('Favorites unavailable');
    if (request.method === 'POST') { store.add(JSON.parse(request.body).station_id); return {}; }
    if (request.method === 'DELETE') { store.delete(decodeURIComponent(path.split('/').at(-1))); return {}; }
    return { favorites: [...store].map(station_id => ({ station_id })) };
  };
  const context = vm.createContext({ React, api, AbortController, AbortSignal, setTimeout, clearTimeout,
    auth: { currentUser: options.authPending ? null : user }, logIn: options.logIn || (() => {}), logOut() {},
    StationSearch: 'StationSearch', NearbyStations: 'NearbyStations', StationPage: 'StationPage', ExplorePage: 'ExplorePage', PlannerPage: 'PlannerPage', SubscribeToggle: 'SubscribeToggle', NotificationBell: 'NotificationBell', mergeComplexes: list => list, primaryId: id => id,
    useI18n: () => ({ language: 'en', setLanguage() {}, t: key => ({ appName: 'NYC Transit Hub', tagline: 'Plan with live and scheduled transit information.', language: 'Language', english: 'English', chinese: '简体中文', dashboard: 'Dashboard', explore: 'Explore & map', planner: 'Journey planner', services: 'Service info', notifications: 'Notifications', liveMode: 'Live mode', demoMode: 'Demo mode', modeUnavailable: 'Backend mode unavailable', checkingBackend: 'Checking backend…', loading: 'Loading…', retry: 'Retry', signOut: 'Sign out', signIn: 'Sign in with Google', checkingSignIn: 'Checking sign-in…', savedStations: 'Saved stations', signInToSaveStations: 'Sign in to save stations.', retrySavedStations: 'Retry saved stations', saveStation: 'Save current station', removeSavedStation: 'Remove current station', removeSaved: 'Remove saved item', save: 'Save', saved: 'Saved', updating: 'Updating…', subwayStation: 'Subway station', originalMta: 'Original MTA text' })[key] || key }),
    onAuthStateChanged: (_auth, callback) => { authChanged = callback; if (!options.authPending) callback(user); return () => {}; },
    useState(initial) { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }]; },
    useEffect(fn, next) { const i = cursor++; if (!deps[i] || next.some((value, index) => value !== deps[i][index])) { deps[i] = next; effects.push(() => { cleanup[i]?.(); cleanup[i] = fn(); }); } },
  });
  vm.runInContext(code + '\nglobalThis.render = HomePage;', context);
  function render() { cursor = 0; tree = context.render(); while (effects.length) effects.shift()(); return tree; }
  const flush = async () => { for (let i = 0; i < 4; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
  const nodes = () => {
    const output = [];
    function walk(node) { if (Array.isArray(node)) node.forEach(walk); else if (node && typeof node === 'object') { output.push(node); node.children.forEach(walk); } }
    walk(tree); return output;
  };
  const text = node => Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.children) : node == null || node === false ? '' : String(node);
  const button = label => nodes().find(node => node.type === 'button' && (text(node) === label || node.props['aria-label'] === label) && !(node.props.className || '').includes('row-main'))
    || nodes().find(node => node.type === 'button' && (node.props.className || '').includes('row-main') && text(node).startsWith(label));
  render();
  return { flush, nodes, text, button, signOut: () => { context.auth.currentUser = null; authChanged(null); }, restore: next => { context.auth.currentUser = next; authChanged(next); }, user, dispose: () => cleanup.forEach(fn => fn?.()) };
}

test('favorites are discoverable, save, restore after remount, select and remove', async () => {
  const store = new Set();
  const first = mount(store);
  await first.flush();
  assert.equal(first.button('Save current station').props.disabled, false);
  const header = first.nodes().find(node => (node.props.className || '').includes('station-header'));
  assert.ok(first.text(header).includes('Union Square'), 'save star sits next to the station name');
  assert.equal(first.button('Save current station').props['aria-pressed'], false);
  await first.button('Save current station').props.onClick();
  await first.flush();
  assert.ok(first.button('Remove current station'));
  assert.equal(first.button('Remove current station').props['aria-pressed'], true);
  assert.ok(first.button('Remove saved item: Union Square'), 'saved list row has a filled star to remove');
  assert.ok(store.has('R20'));
  first.dispose();
  const reloaded = mount(store);
  await reloaded.flush();
  assert.ok(reloaded.button('Remove current station'));
  reloaded.nodes().find(node => node.type === 'StationSearch').props.onSelect('R21');
  await reloaded.flush();
  assert.ok(reloaded.button('Save current station'));
  reloaded.button('Union Square').props.onClick();
  await reloaded.flush();
  assert.equal(reloaded.nodes().find(node => node.type === 'StationPage').props.station.id, 'R20');
  assert.equal(reloaded.button('Union Square').props['aria-pressed'], true);
  await reloaded.button('Remove current station').props.onClick();
  await reloaded.flush();
  assert.equal(store.size, 0);
  assert.ok(reloaded.button('Save current station'));
  reloaded.dispose();
  const afterRemoval = mount(store);
  await afterRemoval.flush();
  assert.equal(afterRemoval.button('Union Square'), undefined);
  afterRemoval.dispose();
});

test('favorites errors are visible and retry reloads server state', async () => {
  const options = { fail: true };
  const page = mount(new Set(['R20']), options);
  await page.flush();
  assert.ok(page.nodes().some(node => node.props.role === 'alert' && page.text(node).includes('Favorites unavailable')));
  assert.equal(page.button('Save current station').props.disabled, true);
  options.fail = false;
  page.button('Retry saved stations').props.onClick();
  await page.flush();
  assert.ok(page.button('Remove current station'));
  options.fail = true;
  await page.button('Remove current station').props.onClick();
  await page.flush();
  assert.ok(page.button('Union Square'), 'failed delete retains saved station');
  page.signOut(); await page.flush();
  assert.equal(page.button('Union Square'), undefined);
  page.dispose();
});

test('reload shows a checking state until Firebase restores or rules out the session', async () => {
  const page = mount(new Set(['R20']), { authPending: true });
  await page.flush();
  const header = page.button('Checking sign-in…');
  assert.ok(header);
  assert.equal(header.props.disabled, true);
  assert.ok(!page.nodes().some(node => page.text(node) === 'Sign in to save stations.'));
  page.restore(page.user);
  await page.flush();
  assert.ok(page.button('Sign out'));
  assert.ok(page.button('Union Square'), 'restored session reloads saved stations');
  page.signOut(); await page.flush();
  assert.ok(page.button('Sign in with Google'));
  assert.equal(page.button('Union Square'), undefined);
  page.dispose();
});

test('a canceled sign-in shows no error and a failed one shows its message', async () => {
  let outcome = async () => null;
  const page = mount(new Set(), { authPending: true, logIn: () => outcome() });
  page.restore(null);
  await page.flush();
  await page.button('Sign in with Google').props.onClick();
  await page.flush();
  assert.ok(!page.nodes().some(node => node.props.role === 'alert'));
  assert.equal(page.button('Sign in with Google').props.disabled, false);
  outcome = async () => { throw new Error('Your browser blocked the Google sign-in window.'); };
  await page.button('Sign in with Google').props.onClick();
  await page.flush();
  assert.ok(page.nodes().some(node => node.props.role === 'alert' && page.text(node).includes('blocked')));
  assert.equal(page.button('Sign in with Google').props.disabled, false, 'user can retry after a failure');
  outcome = () => new Promise(() => {}); // popup closed but Firebase never reports it
  page.button('Sign in with Google').props.onClick();
  await page.flush();
  assert.equal(page.button('Sign in with Google').props.disabled, false, 'an unanswered popup does not lock the button');
  page.dispose();
});

test('express variants like FX show as the plain line in the station header', async () => {
  stations[0].routes = ['A', 'C', 'F', 'FX'];
  const page = mount(new Set());
  await page.flush();
  const header = page.nodes().find(node => (node.props.className || '').includes('station-header'));
  const bullets = page.nodes().filter(node => node.props['data-route'] && page.text(header).includes(page.text(node)));
  assert.deepEqual([...new Set(bullets.map(node => node.props['data-route']))], ['A', 'C', 'F']);
  stations[0].routes = ['R'];
  page.dispose();
});
