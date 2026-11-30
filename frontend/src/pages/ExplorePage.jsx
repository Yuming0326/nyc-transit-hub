import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ResourceState from '../components/ResourceState';
import TransitMap from '../components/TransitMap';
import { stationLines } from '../services/lines';
import { useSavedItems } from '../hooks/useSavedItems';
import { rememberTargetName, useTargetLabel } from '../hooks/useTargetLabel';
import { targetKey } from '../services/targets';
import { api } from '../services/api';
import { mergeComplexes, primaryId } from '../services/complexes';
import { loadPatterns, partTimeStops } from '../services/directions';
import { auth, logIn } from '../services/firebase';
import { useApiResource } from '../hooks/useApiResource';
import { BUS_GROUPS, busGroup, busShortName, lineOf, routeColor } from '../services/routeColors';
import { useI18n } from '../i18n';
import './explore.css';

// Explore-only strings live here so this page doesn't conflict with i18n.jsx edits elsewhere.
const STRINGS = {
  en: {
    allRoutes: 'All routes', pickLine: 'Pick a line', findBusRoute: 'Find a bus route', all: 'All', manhattan: 'Manhattan', bronx: 'Bronx', brooklyn: 'Brooklyn', queens: 'Queens', statenIsland: 'Staten Island', express: 'Express', other: 'Other',
    showingOf: (shown, total) => `Showing ${shown} of ${total}. Type to narrow it down.`, typeToSearch: 'Type a route like M15 or B63, or pick a borough.',
    stops: 'Stops', stations: 'Stations', filterStops: 'Filter stops', showAll: total => `Show all ${total}`, showFewer: 'Show fewer', noStopMatch: 'No stops match.',
    alerts: count => `${count} service alert${count === 1 ? '' : 's'}`, noAlerts: 'No active alerts on this route', alertsUnavailable: 'Alerts are unavailable right now. Check mta.info before you travel.', checkingAlerts: 'Checking alerts…',
    nextDepartures: 'Next departures', now: 'Now', min: 'min', refreshesEvery: 'Refreshes every 30 s', updated: 'Updated', otherLines: 'Show all lines here', thisLine: 'Only this line', noArrivals: 'No upcoming arrivals reported.', directionUnknown: 'Other direction',
    noRouteHere: route => `No ${route} trains are due here right now.`, partTimeNote: route => `Not every ${route} train stops here. Some only run express past it, so it may be served only at certain times (for example late nights).`, otherLinesHere: 'Other lines here', partTime: 'Part-time',
    mapHint: 'Scroll or use + and − to zoom, drag to move. Tap a station for arrivals.', busMapHint: 'Pick a bus route to see it on the map.', vehicles: count => `${count} bus${count === 1 ? '' : 'es'} on the road`, vehiclesUnavailable: 'Live bus positions unavailable', zoomIn: 'Zoom in', zoomOut: 'Zoom out', resetView: 'Fit route', bus: 'Bus',
    saved: 'Saved', savedStops: 'Saved stops', savedLines: 'Saved lines', noSavedLines: 'Tap ☆ Save on a line to keep it here.', signIn: 'Sign in', signInToSaveLines: 'to save lines here.', signInToSave: 'Sign in to save routes and stops.', close: 'Close',
  },
  zh: {
    allRoutes: '全部线路', pickLine: '选择线路', findBusRoute: '查找公交线路', all: '全部', manhattan: '曼哈顿', bronx: '布朗克斯', brooklyn: '布鲁克林', queens: '皇后区', statenIsland: '史泰登岛', express: '快线', other: '其他',
    showingOf: (shown, total) => `显示 ${shown} / ${total} 条，输入可缩小范围。`, typeToSearch: '输入线路，例如 M15 或 B63，或选择行政区。',
    stops: '站点', stations: '车站', filterStops: '筛选站点', showAll: total => `显示全部 ${total} 个`, showFewer: '收起', noStopMatch: '没有匹配的站点。',
    alerts: count => `${count} 条服务提醒`, noAlerts: '这条线路目前没有服务提醒', alertsUnavailable: '暂时无法获取服务提醒，出行前请查看 mta.info。', checkingAlerts: '正在检查提醒…',
    nextDepartures: '即将到站', now: '即将', min: '分钟', refreshesEvery: '每 30 秒刷新', updated: '更新于', otherLines: '显示本站所有线路', thisLine: '只看这条线路', noArrivals: '暂无到站信息。', directionUnknown: '其他方向',
    noRouteHere: route => `目前没有即将到站的 ${route} 列车。`, partTimeNote: route => `并非每班 ${route} 列车都停靠本站，部分列车快车通过，可能只在特定时段停靠（例如深夜）。`, otherLinesHere: '本站其他线路', partTime: '部分时段',
    mapHint: '滚动或使用 + / − 缩放，拖动以移动。点击车站查看到站。', busMapHint: '选择一条公交线路后在地图上显示。', vehicles: count => `${count} 辆公交运行中`, vehiclesUnavailable: '暂无实时车辆位置', zoomIn: '放大', zoomOut: '缩小', resetView: '适应线路', bus: '公交',
    saved: '收藏', savedStops: '收藏的站点', savedLines: '收藏的线路', noSavedLines: '在线路页点击 ☆ 收藏，它会出现在这里。', signIn: '登录', signInToSaveLines: '后可在这里收藏线路。', signInToSave: '登录后可收藏线路和站点。', close: '关闭',
  },
};

const STOP_LIMIT = 8;
const BUS_LIMIT = 10;
const REFRESH_MS = 30000;

function clock(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function minutesAway(value, now, s) {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return '—';
  const minutes = Math.max(0, Math.ceil((time - now) / 60000));
  return minutes === 0 ? s.now : `${minutes} ${s.min}`;
}

export function RouteBullet({ mode, id, label, small }) {
  const text = mode === 'bus' ? busShortName(label || id) : lineOf(label || id);
  return <span className={`route${small ? ' small' : ''}${mode === 'bus' ? ' bus' : ''}`} data-route={mode === 'bus' ? undefined : lineOf(id)}>{text}</span>;
}

function SavedChip({ item, onOpen }) {
  const label = useTargetLabel(item.target);
  const { target } = item;
  const name = label.name || target.id;
  return <button type="button" className="chip saved-chip" onClick={() => onOpen(target, label.data)} disabled={label.missing} title={name}>
    <span aria-hidden="true" className="star">★</span>
    {target.type === 'route' ? <RouteBullet mode={target.mode} id={target.id} label={target.mode === 'bus' ? (label.data?.route?.short_name || target.id) : target.id} small /> : null}
    <span className="saved-chip-name">{target.type === 'route' ? (label.data?.route?.name || (name.includes(' · ') ? name.split(' · ')[1] : '')) : name}</span>
  </button>;
}

function RouteAlerts({ resource, mode, s }) {
  const alerts = Array.isArray(resource.data?.alerts) ? resource.data.alerts : [];
  if (resource.loading && !resource.data) return <p className="muted alert-line" role="status">{s.checkingAlerts}</p>;
  if (resource.error && !resource.data) return <p className="muted alert-line" role="status"><span aria-hidden="true">ⓘ</span> {s.alertsUnavailable}</p>;
  if (!alerts.length) return <p className="alert-line alert-ok"><span aria-hidden="true">✓</span> {s.noAlerts}</p>;
  return <section className="alerts-panel has-alerts explore-alerts" aria-label={s.alerts(alerts.length)}>
    <h3><span aria-hidden="true">⚠</span> {s.alerts(alerts.length)}</h3>
    {alerts.map((alert, index) => {
      const routeIds = Array.isArray(alert?.route_ids) ? alert.route_ids : [];
      return <details className="alert" key={alert?.id || index}>
        <summary><span className="bullets">{(mode === 'bus' ? routeIds : stationLines(routeIds)).slice(0, 6).map(route => <RouteBullet key={route} mode={mode} id={route} small />)}</span><strong>{alert?.header || 'Service alert'}</strong></summary>
        {alert?.description && <p>{alert.description}</p>}
      </details>;
    })}
  </section>;
}

function Arrivals({ resource, mode, routeId, partTime = false, s }) {
  const [onlyRoute, setOnlyRoute] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const { reload } = resource;
  // Live countdowns: re-render every 15 s and refetch every 30 s.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    const refresh = setInterval(() => reload(), REFRESH_MS);
    return () => { clearInterval(tick); clearInterval(refresh); };
  }, [reload]);
  useEffect(() => { setNow(Date.now()); }, [resource.data]);
  const all = (resource.data?.arrivals || [])
    .filter(item => !(Date.parse(item.arrival_time) < now - 30000))
    .sort((a, b) => (Date.parse(a.arrival_time) || Infinity) - (Date.parse(b.arrival_time) || Infinity));
  const sameRoute = item => mode === 'bus' ? busShortName(item.route_id) === busShortName(routeId) : lineOf(item.route_id) === lineOf(routeId);
  const canFilter = mode === 'subway' && Boolean(routeId) && all.some(sameRoute) && all.some(item => !sameRoute(item));
  // The chosen line has nothing due here (often a part-time stop): say so, then offer the other lines.
  const noneOnRoute = mode === 'subway' && Boolean(routeId) && !all.some(sameRoute);
  const rows = canFilter && onlyRoute ? all.filter(sameRoute) : all;
  const groups = [];
  for (const item of rows) {
    const key = item.direction || (item.direction_id != null ? `Direction ${item.direction_id}` : s.directionUnknown);
    let group = groups.find(entry => entry.key === key);
    if (!group) { group = { key, items: [] }; groups.push(group); }
    if (group.items.length < 4) group.items.push(item);
  }
  const notice = noneOnRoute && Boolean(resource.data) && <div className="route-missing">
    <p><RouteBullet mode={mode} id={routeId} small /> <strong>{s.noRouteHere(lineOf(routeId))}</strong></p>
    {partTime && <p className="muted">{s.partTimeNote(lineOf(routeId))}</p>}
    {rows.length > 0 && <h3 className="other-lines-heading">{s.otherLinesHere}</h3>}
  </div>;
  return <ResourceState {...resource} onRetry={reload} empty={Boolean(resource.data) && !rows.length && !notice} emptyMessage={s.noArrivals}>
    {notice}
    {canFilter && <div className="chips"><button type="button" className="chip" aria-pressed={onlyRoute} onClick={() => setOnlyRoute(true)}><RouteBullet mode={mode} id={routeId} small />&nbsp;{s.thisLine}</button><button type="button" className="chip" aria-pressed={!onlyRoute} onClick={() => setOnlyRoute(false)}>{s.otherLines}</button></div>}
    {groups.map(group => <div className="direction-group" key={group.key}>
      <h3>{group.key}</h3>
      <ol className="arrivals">{group.items.map(item => <li className="arrival" key={item.id}>
        <RouteBullet mode={mode} id={item.route_id} />
        <div><strong>{item.destination || group.key}</strong></div>
        <span className="eta"><b>{minutesAway(item.arrival_time, now, s)}</b><small>{clock(item.arrival_time)}</small></span>
      </li>)}</ol>
    </div>)}
  </ResourceState>;
}

// Arrivals for one stop, or for every platform of a station complex (Fulton St 2/3, 4/5, A/C, J/Z), combined.
function useArrivals(paths) {
  const key = paths.join('|');
  const [state, setState] = useState({ data: null, error: '', loading: Boolean(key) });
  const request = useRef(0);
  const load = useCallback(async () => {
    if (!key) return;
    const id = ++request.current;
    setState(previous => ({ ...previous, error: '', loading: true }));
    try {
      const results = await Promise.all(key.split('|').map(path => api(path, { signal: AbortSignal.timeout(45000) })));
      const data = results.length === 1 ? results[0] : { ...results[0], arrivals: results.flatMap((result, index) => (result?.arrivals || []).map(item => ({ ...item, id: `${index}:${item.id}` }))) };
      if (id === request.current) setState({ data, error: '', loading: false });
    } catch (error) {
      if (id === request.current) setState(previous => ({ ...previous, error: error.name === 'TimeoutError' ? 'Request timed out. Please retry.' : error.message, loading: false }));
    }
  }, [key]);
  useEffect(() => {
    setState({ data: null, error: '', loading: Boolean(key) });
    load();
    return () => { request.current += 1; };
  }, [key, load]);
  return { ...state, reload: load };
}

export default function ExplorePage({ user, openTarget, onOpenLine, onOpenStation }) {
  const { t, language } = useI18n();
  const s = STRINGS[language] || STRINGS.en;
  const saved = useSavedItems(user);
  const [mode, setMode] = useState('subway');
  const [routeId, setRouteId] = useState('');
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [busFilter, setBusFilter] = useState('');
  const [stopQuery, setStopQuery] = useState('');

  // Fetch the full route list once per mode and filter locally, so typing never waits on the network.
  const routes = useApiResource(`/${mode}/routes`);
  const detail = useApiResource(routeId ? `/${mode}/routes/${encodeURIComponent(routeId)}` : null, { enabled: Boolean(routeId) });
  // The full subway map loads once and the chosen line is highlighted; bus geometry (~10 MB unfiltered) waits for a route.
  const mapPath = mode === 'subway' ? '/map?mode=subway' : routeId ? `/map?mode=bus&route_id=${encodeURIComponent(routeId)}` : null;
  const map = useApiResource(mapPath, { enabled: Boolean(mapPath) });
  const vehicles = useApiResource(mode === 'bus' && routeId ? `/bus/vehicles?route_id=${encodeURIComponent(routeId)}` : null, { enabled: mode === 'bus' && Boolean(routeId) });
  const alerts = useApiResource(routeId ? `/transit/alerts?mode=${mode}&route_id=${encodeURIComponent(routeId)}` : null, { enabled: Boolean(routeId) });
  // One station per complex on the map and in stop lists, like the dashboard.
  const mergedStations = useMemo(() => (mode === 'subway' && Array.isArray(map.data?.stations)
    ? mergeComplexes(map.data.stations.filter(item => item?.id).map(item => ({ ...item, routes: Array.isArray(item.routes) ? item.routes : [] })))
    : null), [mode, map.data]);
  const complexOf = useMemo(() => new Map((mergedStations || []).flatMap(station => (station.memberIds || [station.id]).map(id => [id, station]))), [mergedStations]);
  const mapData = useMemo(() => (mergedStations ? { ...map.data, stations: mergedStations } : map.data), [map.data, mergedStations]);
  // A station opened from the dashboard arrives as just an id; fill in its name, lines and platforms.
  const station = selected && mode === 'subway' ? { ...selected, ...(complexOf.get(selected.id) || {}) } : selected;
  const arrivalPaths = !station ? [] : mode === 'bus'
    ? [`/bus/stops/${encodeURIComponent(station.id)}/arrivals${routeId ? `?route_id=${encodeURIComponent(routeId)}` : ''}`]
    : (station.memberIds?.length ? station.memberIds : [station.id]).map(id => `/stations/${encodeURIComponent(id)}/arrivals`);
  const arrivals = useArrivals(arrivalPaths);

  const { reload: reloadVehicles } = vehicles;
  useEffect(() => {
    if (mode !== 'bus' || !routeId) return undefined;
    const timer = setInterval(() => reloadVehicles(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [mode, routeId, reloadVehicles]);

  const routeRows = Array.isArray(routes.data?.routes) ? routes.data.routes : [];
  // FX, 6X and 7X ride the same tracks as F, 6 and 7, so the picker shows one bullet per line.
  const subwayLines = mode === 'subway' ? routeRows.filter(route => lineOf(route.id) === route.id || !routeRows.some(other => other.id === lineOf(route.id))) : [];
  const busMatches = useMemo(() => {
    if (mode !== 'bus') return [];
    const q = query.trim().toLowerCase();
    return routeRows
      .filter(route => !busFilter || busGroup(route.short_name) === busFilter)
      .filter(route => !q || `${route.short_name} ${route.name}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const aName = String(a.short_name).toLowerCase(), bName = String(b.short_name).toLowerCase();
        const rank = name => (name === q ? 0 : name.startsWith(q) ? 1 : 2);
        return rank(aName) - rank(bName) || aName.localeCompare(bName, undefined, { numeric: true });
      });
  }, [mode, routeRows, query, busFilter]);

  const entities = mode === 'bus' ? detail.data?.stops : detail.data?.stations;
  const entityRows = !Array.isArray(entities) ? [] : mode === 'bus' ? entities
    : entities.map(item => complexOf.get(item.id) || item).filter((item, index, rows) => rows.findIndex(other => primaryId(other.id) === primaryId(item.id)) === index);
  const stopMatches = stopQuery.trim() ? entityRows.filter(item => item.name.toLowerCase().includes(stopQuery.trim().toLowerCase())) : entityRows;
  const visibleStops = stopMatches;
  // Stations only some trips of this line stop at, from the MTA trip patterns.
  const [patterns, setPatterns] = useState(null);
  useEffect(() => { if (mode === 'subway' && routeId && !patterns) loadPatterns().then(setPatterns); }, [mode, routeId, patterns]);
  const partTime = useMemo(() => mode === 'subway' && routeId && patterns ? partTimeStops(patterns, routeId) : new Set(), [mode, routeId, patterns]);
  const isPartTime = entity => {
    const ids = entity?.memberIds?.length ? entity.memberIds : [entity?.id];
    return ids.some(id => partTime.has(id)) && !ids.some(id => !partTime.has(id) && (patterns?.[routeId] || []).some(([, seq]) => seq.split(' ').includes(id)));
  };
  // The station list scrolls; keep the chosen station (e.g. picked on the map) in view.
  const stopListRef = useRef(null);
  useEffect(() => {
    const list = stopListRef.current;
    const row = list?.querySelector('[aria-pressed="true"]')?.closest('li');
    // Scroll only the list (not the page) so the chosen row sits in the middle.
    if (row && (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2;
  }, [selected?.id]);
  const vehicleRows = Array.isArray(vehicles.data?.vehicles) ? vehicles.data.vehicles : [];

  function resetRoute() { setRouteId(''); setSelected(null); setStopQuery(''); }
  function changeMode(next) { if (next === mode) return; setMode(next); resetRoute(); setQuery(''); setBusFilter(''); }
  // A line bullet on the shared station view (dashboard or here) opens that line, keeping the station.
  useEffect(() => {
    if (!openTarget) return;
    setMode(openTarget.mode); setRouteId(openTarget.routeId || ''); setQuery(''); setBusFilter(''); setStopQuery('');
    setSelected(openTarget.station || (openTarget.stationId ? { id: primaryId(openTarget.stationId) } : null));
  }, [openTarget]);
  function chooseRoute(id) { setRouteId(id); setSelected(null); setStopQuery(''); }
  function openSaved(target, data) {
    setMode(target.mode); setQuery(''); setStopQuery('');
    if (target.type === 'route') { setRouteId(target.id); setSelected(null); return; }
    // A saved bus stop opens on one of its routes so the map and arrivals have context.
    const routeIds = Array.isArray(data?.route_ids) ? data.route_ids : [];
    setRouteId(routeIds[0] || '');
    setSelected({ id: target.id, name: data?.stop?.name || data?.station?.name || target.id, latitude: data?.stop?.latitude, longitude: data?.stop?.longitude });
  }

  const routeInfo = detail.data?.route || routeRows.find(route => route.id === routeId);
  const routeShort = routeInfo?.short_name || (mode === 'bus' ? busShortName(routeId) : routeId);
  const routeName = routeInfo?.name && routeInfo.name !== routeInfo.short_name ? routeInfo.name : '';
  const routeLabel = routeName ? `${routeShort} · ${routeName}` : routeShort;
  const routeTarget = routeId ? { mode, type: 'route', id: routeId } : null;
  const stopTarget = mode === 'bus' && selected ? { mode: 'bus', type: 'stop', id: selected.id } : null;
  // Saved stops get their own panel; saved lines sit at the top of "Pick a line".
  const savedRows = saved.items.filter(item => item.target.type === 'stop');
  const savedLines = saved.items.filter(item => item.target.type === 'route' && item.target.mode === mode);
  function signIn() { logIn().catch(() => {}); }
  function saveControl(target, label, large = false) {
    if (!target) return null;
    // Signed out: the star still shows and starts sign-in, so saving is discoverable.
    if (!user) return auth && large ? <button type="button" className="star-button large" title={s.signInToSave} onClick={signIn}><span aria-hidden="true">☆</span><span className="star-label">{t('save')}</span></button> : null;
    const isSaved = saved.isSaved(target);
    const busy = saved.pendingKey === targetKey(target);
    return <button type="button" className={`star-button${large ? ' large' : ''}${isSaved ? ' is-saved' : ''}`} aria-pressed={isSaved} aria-busy={busy} aria-label={`${isSaved ? t('removeSaved') : t('save')}: ${label}`} disabled={saved.loading || Boolean(saved.error) || Boolean(saved.pendingKey)} onClick={() => { rememberTargetName(target, label); saved.toggle(target); }}>
      <span aria-hidden="true">{isSaved ? '★' : '☆'}</span>{large && <span className="star-label">{busy ? t('updating') : isSaved ? t('saved') : t('save')}</span>}
    </button>;
  }
  const selectedLines = mode === 'subway' && Array.isArray(station?.routes) ? stationLines(station.routes) : [];

  return <div className="dash explore">
    <div className="dash-side explore-side">
      {user && (savedRows.length > 0 || saved.error || saved.actionError) && <section className="panel list-panel" aria-labelledby="explore-saved">
        <h2 id="explore-saved">{s.savedStops}</h2>
        {saved.error ? <div className="state-message"><p className="error" role="alert">{saved.error}</p><button type="button" onClick={saved.reload}>{t('retry')}</button></div>
          : <div className="chips saved-chips">{savedRows.map(item => <SavedChip key={item.id} item={item} onOpen={openSaved} />)}</div>}
        {saved.actionError && <p className="error" role="alert">{saved.actionError}</p>}
      </section>}

      <section className="panel list-panel">
        <div className="chips mode-chips" role="group" aria-label={t('transitMode')}>{['subway', 'bus'].map(value => <button type="button" key={value} className="chip" aria-pressed={mode === value} onClick={() => changeMode(value)}>{t(value)}</button>)}</div>

        {!routeId && auth && <div className="saved-lines" aria-labelledby="saved-lines-heading">
          <h2 id="saved-lines-heading"><span aria-hidden="true" className="star">★</span> {s.savedLines}</h2>
          {!user ? <p className="muted"><button type="button" className="link-button inline" onClick={signIn}>{s.signIn}</button> {s.signInToSaveLines}</p>
            : saved.loading ? <p className="muted" role="status">{t('loading')}</p>
            : !savedLines.length ? <p className="muted">{s.noSavedLines}</p>
            : mode === 'subway'
              ? <div className="line-grid">{savedLines.map(item => <button type="button" key={item.id} className="line-button" onClick={() => chooseRoute(item.target.id)} aria-label={item.target.id} title={routeRows.find(route => route.id === item.target.id)?.name}><RouteBullet mode="subway" id={item.target.id} /></button>)}</div>
              : <ul className="row-list">{savedLines.map(item => { const route = routeRows.find(row => row.id === item.target.id); return <li key={item.id} className="row-item"><button type="button" className="row-main" onClick={() => chooseRoute(item.target.id)}>
                  <span className="row-text"><strong>{route?.name || busShortName(item.target.id)}</strong></span>
                  <RouteBullet mode="bus" id={item.target.id} label={route?.short_name} small />
                </button></li>; })}</ul>}
        </div>}

        {!routeId && mode === 'subway' && <>
          <h2>{s.pickLine}</h2>
          <ResourceState {...routes} onRetry={routes.reload} empty={Boolean(routes.data) && !routeRows.length} emptyMessage={t('noRoutes')}>
            <div className="line-grid">{subwayLines.map(route => <button type="button" key={route.id} className="line-button" onClick={() => chooseRoute(route.id)} aria-label={`${route.short_name || route.id} ${route.name || ''}`} title={route.name}><RouteBullet mode="subway" id={route.id} label={route.short_name || route.id} /></button>)}</div>
          </ResourceState>
        </>}

        {!routeId && mode === 'bus' && <>
          <h2>{s.findBusRoute}</h2>
          <label htmlFor="bus-route-search" className="visually-hidden">{s.findBusRoute}</label>
          <div className="search-box"><span aria-hidden="true">⌕</span><input id="bus-route-search" type="search" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setQuery(''); }} placeholder={t('busRouteHint')} /></div>
          <div className="chips borough-chips" role="group" aria-label="Borough">
            <button type="button" className="chip" aria-pressed={busFilter === ''} onClick={() => setBusFilter('')}>{s.all}</button>
            {BUS_GROUPS.map(([key]) => <button type="button" key={key} className="chip" aria-pressed={busFilter === key} onClick={() => setBusFilter(busFilter === key ? '' : key)}>{s[key]}</button>)}
          </div>
          <ResourceState {...routes} onRetry={routes.reload} empty={Boolean(routes.data) && !busMatches.length} emptyMessage={t('noRoutes')}>
            {!query.trim() && !busFilter ? <p className="muted">{s.typeToSearch}</p> : <>
              <ul className="row-list">{busMatches.slice(0, BUS_LIMIT).map(route => <li key={route.id} className="row-item"><button type="button" className="row-main" onClick={() => chooseRoute(route.id)}>
                <span className="row-text"><strong>{route.name || route.short_name}</strong></span>
                <RouteBullet mode="bus" id={route.id} label={route.short_name} small />
              </button></li>)}</ul>
              {busMatches.length > BUS_LIMIT && <p className="muted">{s.showingOf(BUS_LIMIT, busMatches.length)}</p>}
            </>}
          </ResourceState>
        </>}

        {routeId && <>
          <button type="button" className="link-button back-link" onClick={resetRoute}>← {s.allRoutes}</button>
          <div className="route-header">
            <RouteBullet mode={mode} id={routeId} label={routeShort} />
            <div className="route-title"><strong>{routeName || routeShort}</strong><small>{t(mode === 'bus' ? 'busRoute' : 'subwayRoute')}</small></div>
            {saveControl(routeTarget, routeLabel, true)}
          </div>
          <RouteAlerts resource={alerts} mode={mode} s={s} />
          <ResourceState {...detail} onRetry={detail.reload} empty={Boolean(detail.data) && !entityRows.length} emptyMessage={t('noStops')}>
            <div className="stops-heading"><h3>{mode === 'bus' ? s.stops : s.stations} <span className="muted">· {entityRows.length}</span></h3></div>
            {entityRows.length > STOP_LIMIT && <div className="search-box small-search"><span aria-hidden="true">⌕</span><label htmlFor="stop-filter" className="visually-hidden">{s.filterStops}</label><input id="stop-filter" type="search" autoComplete="off" value={stopQuery} onChange={event => setStopQuery(event.target.value)} placeholder={s.filterStops} /></div>}
            <ul ref={stopListRef} className="row-list stop-list" style={{ '--line-color': routeColor(routeId, mode) }}>
              {visibleStops.map(entity => <li key={entity.id} className={isPartTime(entity) ? 'row-item part-time' : 'row-item'}><button type="button" className="row-main" aria-pressed={selected?.id === entity.id} onClick={() => setSelected(entity)}>
                <span className="row-text"><strong>{entity.name}</strong>{isPartTime(entity) && <small className="part-time-tag">{s.partTime}</small>}</span>
                {mode === 'subway' && Array.isArray(entity.routes) && <span className="bullets" aria-hidden="true">{stationLines(entity.routes).filter(route => route !== lineOf(routeId)).slice(0, 6).map(route => <span key={route} className="route small" data-route={route}>{route}</span>)}</span>}
              </button></li>)}
            </ul>
            {stopQuery.trim() && !stopMatches.length && <p className="muted">{s.noStopMatch}</p>}
          </ResourceState>
        </>}
      </section>
    </div>

    <div className="dash-main explore-main">
      <section className="panel map-panel">
        <div className="panel-heading"><h2>{t('interactiveMap')}</h2>{routeId && <RouteBullet mode={mode} id={routeId} label={routeShort} small />}</div>
        {!mapPath ? <p className="muted">{s.busMapHint}</p> : <ResourceState {...map} onRetry={map.reload}>
          <TransitMap data={mapData} mode={mode} routeId={routeId} selectedId={selected?.id} onSelect={setSelected} vehicles={mode === 'bus' ? vehicleRows : []} labels={s} />
        </ResourceState>}
        {map.data && <p className="muted map-note">{s.mapHint}{mode === 'bus' && routeId ? ` · ${vehicles.error ? s.vehiclesUnavailable : vehicles.data ? s.vehicles(vehicleRows.length) : ''}` : ''}</p>}
      </section>

      {station && <section className="panel arrivals-panel" aria-live="polite">
        <div className="panel-heading">
          <div><h2>{station.name || station.id}</h2>
            {/* Each line bullet opens that line here; the dashboard link opens the full station view (☆, 🔔, status). */}
            {selectedLines.length > 0 && <span className="bullets station-lines">{selectedLines.map(route => onOpenLine
              ? <button type="button" key={route} className="route-link" title={t('openLineInExplore')} aria-label={`${t('openLineInExplore')}: ${route}`} onClick={() => onOpenLine(route, station.id)}><span className="route small" data-route={route} aria-hidden="true">{route}</span></button>
              : <span key={route} className="route small" data-route={route}>{route}</span>)}</span>}
            {mode === 'subway' && onOpenStation && <button type="button" className="link-button open-dashboard" onClick={() => onOpenStation(station.id)}>{t('openOnDashboard')} →</button>}
          </div>
          <div className="heading-actions">{saveControl(stopTarget, station.name)}<button type="button" className="icon-button" aria-label={s.close} onClick={() => setSelected(null)}><span aria-hidden="true">✕</span></button></div>
        </div>
        <Arrivals key={selected.id} resource={arrivals} mode={mode} routeId={routeId} partTime={mode === 'subway' && isPartTime(station)} s={s} />
        <p className="muted source-line">{s.refreshesEvery}</p>
      </section>}
    </div>
  </div>;
}
