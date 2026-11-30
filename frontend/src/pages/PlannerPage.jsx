import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import ResourceState from '../components/ResourceState';
import { rememberTargetName, useTargetLabel } from '../hooks/useTargetLabel';
import { useI18n } from '../i18n';
import { lineLabel, stationLines } from '../services/lines';

const Bullets = ({ routes }) => <span className="bullets" aria-hidden="true">{stationLines(routes).map(route => <span key={route} className="route small" data-route={route}>{route}</span>)}</span>;

function localInputValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
const clock = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
const minutes = seconds => Math.max(0, Math.round((Number(seconds) || 0) / 60));

// Debounced search against one endpoint; returns rows from `key` in the response.
function useSearch(path, key, enabled = true) {
  const [state, setState] = useState({ rows: [], loading: false, error: '' });
  useEffect(() => {
    if (!enabled || !path) { setState({ rows: [], loading: false, error: '' }); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState(previous => ({ ...previous, loading: true, error: '' }));
      try {
        const data = await api(path, { signal: controller.signal });
        if (!controller.signal.aborted) setState({ rows: Array.isArray(data?.[key]) ? data[key] : [], loading: false, error: '' });
      } catch (error) { if (!controller.signal.aborted) setState({ rows: [], loading: false, error: error.message }); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, key, enabled]);
  return state;
}

function SearchStatus({ state }) {
  const { t } = useI18n();
  return <>{state.loading && <p role="status" className="muted">{t('searching')}</p>}{state.error && <p role="alert" className="error">{state.error}</p>}</>;
}

function SubwayPicker({ id, onPick }) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const search = useSearch(`/stations?search=${encodeURIComponent(query.trim())}`, 'stations');
  return <>
    <div className="search-box"><span aria-hidden="true">⌕</span><input id={id} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('searchStationsHint')} autoComplete="off" /></div>
    <SearchStatus state={search} />
    {query.trim() && <ul className="row-list picker-results">{search.rows.slice(0, 8).map(station => <li key={station.id} className="row-item"><button type="button" className="row-main" onClick={() => onPick({ type: 'station', mode: 'subway', id: station.id, name: station.name })}><span className="row-text"><strong>{station.name}</strong></span><Bullets routes={station.routes} /></button></li>)}</ul>}
  </>;
}

function BusPicker({ id, onPick }) {
  const { t } = useI18n();
  const [routeQuery, setRouteQuery] = useState('');
  const [route, setRoute] = useState(null);
  const [stopQuery, setStopQuery] = useState('');
  const routes = useSearch(routeQuery.trim() ? `/bus/routes?search=${encodeURIComponent(routeQuery.trim())}` : null, 'routes', !route);
  const stops = useSearch(route ? `/bus/stops?route_id=${encodeURIComponent(route.id)}${stopQuery.trim() ? `&search=${encodeURIComponent(stopQuery.trim())}` : ''}` : null, 'stops', Boolean(route));
  if (!route) return <>
    <div className="search-box"><span aria-hidden="true">⌕</span><input id={id} type="search" value={routeQuery} onChange={event => setRouteQuery(event.target.value)} placeholder={t('busRouteHint')} autoComplete="off" /></div>
    <SearchStatus state={routes} />
    {routeQuery.trim() && !routes.loading && !routes.error && !routes.rows.length && <p className="muted">{t('noRoutes')}</p>}
    <ul className="row-list picker-results">{routes.rows.slice(0, 8).map(row => <li key={row.id} className="row-item"><button type="button" className="row-main" onClick={() => { setRoute(row); setStopQuery(''); }}><span className="route small bus">{row.short_name || row.id}</span><span className="row-text grow"><strong>{row.name}</strong></span></button></li>)}</ul>
  </>;
  return <>
    <p className="selection-chip"><span><small>{t('busRoute')}</small><strong><span className="route small bus">{route.short_name || route.id}</span> {route.name}</strong></span> <button type="button" aria-label={t('changeRoute')} onClick={() => setRoute(null)}>×</button></p>
    <div className="search-box"><span aria-hidden="true">⌕</span><input id={id} type="search" value={stopQuery} onChange={event => setStopQuery(event.target.value)} placeholder={t('busStopHint')} autoComplete="off" aria-label={t('busStopHint')} /></div>
    <SearchStatus state={stops} />
    {!stops.loading && !stops.error && !stops.rows.length && <p className="muted">{t('noStops')}</p>}
    <ul className="row-list picker-results">{stops.rows.slice(0, 12).map(stop => <li key={stop.id} className="row-item"><button type="button" className="row-main" onClick={() => onPick({ type: 'stop', mode: 'bus', id: stop.id, name: stop.name })}><span className="row-text"><strong>{stop.name}</strong><small>{stop.id}</small></span></button></li>)}</ul>
  </>;
}

function TargetPicker({ id, label, value, onChange }) {
  const { t } = useI18n();
  const [kind, setKind] = useState('subway');
  function pick(target) {
    rememberTargetName(target, target.name); onChange(target);
    // The result list disappears once picked, so keep keyboard focus on this field's clear button.
    setTimeout(() => document.getElementById(`${id}-clear`)?.focus(), 0);
  }
  return <fieldset className="target-picker"><legend>{label}</legend>
    {value ? <p className="selection-chip"><span><small>{t(value.mode === 'bus' ? 'busStop' : 'subwayStation')}</small><strong>{value.name}</strong></span> <button type="button" id={`${id}-clear`} aria-label={`${t('clear')} ${label}`} onClick={() => onChange(null)}>×</button></p> : <>
      <div className="chips" role="group" aria-label={`${label}: ${t('transitMode')}`}>{['subway', 'bus'].map(mode => <button type="button" className="chip" key={mode} aria-pressed={kind === mode} onClick={() => setKind(mode)}>{t(mode === 'bus' ? 'busStop' : 'subwayStation')}</button>)}</div>
      <label htmlFor={id} className="visually-hidden">{label}</label>
      {kind === 'subway' ? <SubwayPicker id={id} onPick={pick} /> : <BusPicker id={id} onPick={pick} />}
    </>}
  </fieldset>;
}

function Place({ target }) {
  const label = useTargetLabel(target?.id ? target : null);
  return <>{target?.id ? label.name : '—'}</>;
}

// Elevator/escalator status per station, fetched once per station id.
const equipmentCache = new Map();
function loadEquipment(id) {
  if (!equipmentCache.has(id)) equipmentCache.set(id, api(`/stations/${encodeURIComponent(id)}/equipment`).catch(() => null));
  return equipmentCache.get(id);
}

function StationAccess({ target, role }) {
  const { t } = useI18n();
  const [data, setData] = useState(undefined);
  const id = target?.mode === 'subway' && target?.type === 'station' ? target.id : null;
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    setData(undefined);
    loadEquipment(id).then(result => { if (active) setData(result); });
    return () => { active = false; };
  }, [id]);
  if (!id || data === undefined) return null;
  const items = data?.equipment || [];
  const out = item => item.status === 'reported_outage';
  const elevators = items.filter(item => item.type === 'elevator');
  const escalators = items.filter(item => item.type === 'escalator');
  const brokenEscalators = escalators.filter(out);
  const returnText = item => (item.return_to_service_at ? ` · ${t('estimatedReturn')} ${new Date(item.return_to_service_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '');
  const row = (key, dot, content) => <li key={key}><span className={`state-dot ${dot}`} aria-hidden="true" /><span>{content}</span></li>;
  const rows = [];
  // The MTA feed only reports outages; equipment not listed as out is shown as "no reported outage".
  if (!data) rows.push(row('none', 'state-unknown', t('noElevatorInfo')));
  else if (!items.length) rows.push(row('none', 'state-unknown', t('noElevatorsHere')));
  else {
    if (!elevators.length) rows.push(row('no-elevator', 'state-unknown', t('noElevatorStepFree')));
    else if (elevators.every(out)) rows.push(row('all-out', 'state-bad', <strong className="access-outage">{t('noWorkingElevator')}</strong>));
    for (const item of elevators) rows.push(row(item.id, out(item) ? 'state-bad' : 'state-ok', out(item)
      ? <span className="access-outage"><strong>{t('elevator')} {t('outOfService')}</strong> · {item.description}{returnText(item)}</span>
      : <><strong>{t('elevator')}</strong> · {item.description}</>));
    for (const item of brokenEscalators) rows.push(row(item.id, 'state-bad', <span className="access-outage"><strong>{t('escalator')} {t('outOfService')}</strong> · {item.description}{returnText(item)}</span>));
    const fine = escalators.length - brokenEscalators.length;
    if (fine) rows.push(row('escalators', 'state-ok', `${fine} ${t(fine === 1 ? 'escalatorUnit' : 'escalatorUnits')} · ${t('noReportedOutages').toLowerCase()}`));
  }
  return <div className="leg-access">
    <span className="muted">♿ {t(role)} <Place target={target} /></span>
    <ul>{rows}</ul>
  </div>;
}

function Leg({ leg }) {
  const { t } = useI18n();
  const walk = leg.mode === 'walk';
  const count = Array.isArray(leg.stop_ids) ? leg.stop_ids.length - 1 : 0;
  const badge = walk ? <span className="route walk" aria-hidden="true">🚶</span> : <span className={`route${leg.mode === 'bus' ? ' bus' : ''}`} data-route={leg.mode === 'bus' ? undefined : lineLabel(leg.route_id)}>{leg.mode === 'bus' ? leg.route_id : lineLabel(leg.route_id)}</span>;
  return <li>{badge}<div>
    <strong>{walk ? <>{t('walkTo')} <Place target={leg.to} /></> : <>{t(leg.mode === 'bus' ? 'takeBus' : 'takeSubway')} {leg.mode === 'bus' ? leg.route_id : lineLabel(leg.route_id)}</>}</strong>
    <small>{walk ? `${minutes(leg.duration_seconds)} min` : <>{clock(leg.departure_time)} <Place target={leg.from} /> → {clock(leg.arrival_time)} <Place target={leg.to} />{count > 0 ? ` · ${count} ${t(count === 1 ? 'stop' : 'stops')}` : ''}</>}</small>
    {leg.mode === 'subway' && <><StationAccess target={leg.from} role="boardAt" /><StationAccess target={leg.to} role="exitAt" /></>}
  </div></li>;
}

export default function PlannerPage() {
  const { t } = useI18n();
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [departure, setDeparture] = useState(localInputValue());
  const [allowBus, setAllowBus] = useState(false);
  const [allowSubway, setAllowSubway] = useState(true);
  const [state, setState] = useState({ data: null, loading: false, error: '' });
  const endpointModes = new Set([origin?.mode, destination?.mode].filter(Boolean));
  const modes = ['subway', 'bus'].filter(mode => endpointModes.has(mode) || (mode === 'bus' ? allowBus : allowSubway));
  async function plan(event) {
    event.preventDefault();
    if (state.loading) return; // the button stays focusable while loading
    if (!origin || !destination) { setState({ data: null, loading: false, error: t('selectBoth') }); return; }
    const when = new Date(departure);
    if (Number.isNaN(when.getTime())) { setState({ data: null, loading: false, error: t('invalidDeparture') }); return; }
    setState(previous => ({ ...previous, loading: true, error: '' }));
    try {
      const data = await api('/journeys', { method: 'POST', signal: AbortSignal.timeout(60000), body: JSON.stringify({ origin: { type: origin.type, mode: origin.mode, id: origin.id }, destination: { type: destination.type, mode: destination.mode, id: destination.id }, departure_time: when.toISOString(), modes, optimization: 'fewest_transfers' }) });
      setState({ data, loading: false, error: '' });
    } catch (error) { setState({ data: null, loading: false, error: error.name === 'TimeoutError' ? t('timedOut') : error.message }); }
  }
  const journeys = state.data?.journeys || [];
  return <div className="dash"><div className="dash-side"><form className="panel list-panel planner-form" onSubmit={plan} noValidate><h2>{t('planJourney')}</h2><p className="muted">{t('plannerNote')}</p>
    <TargetPicker id="origin" label={t('origin')} value={origin} onChange={setOrigin} />
    <button type="button" className="swap-button" onClick={() => { setOrigin(destination); setDestination(origin); }} disabled={!origin && !destination}><span aria-hidden="true">⇅</span> {t('swap')}</button>
    <TargetPicker id="destination" label={t('destination')} value={destination} onChange={setDestination} />
    <fieldset className="mode-options"><legend>{t('useModes')}</legend>
      <label><input type="checkbox" checked={endpointModes.has('subway') || allowSubway} disabled={endpointModes.has('subway')} onChange={event => setAllowSubway(event.target.checked)} /> {t('subway')}</label>
      <label><input type="checkbox" checked={endpointModes.has('bus') || allowBus} disabled={endpointModes.has('bus')} onChange={event => setAllowBus(event.target.checked)} /> {t('bus')}</label>
    </fieldset>
    <label htmlFor="departure">{t('departure')}</label><input id="departure" type="datetime-local" value={departure} onChange={event => setDeparture(event.target.value)} required />
    <button className="primary" aria-disabled={state.loading} type="submit">{state.loading ? t('planning') : t('findJourneys')}</button>
  </form></div><div className="dash-main"><section className="panel" aria-live="polite" aria-busy={state.loading}><h2>{t('journeyOptions')}</h2><ResourceState {...state} empty={Boolean(state.data) && !journeys.length} emptyMessage={state.data?.no_path_reason === 'no_service_in_window' ? t('noServiceInWindow') : state.data?.no_path_reason ? `${t('noJourney')} (${state.data.no_path_reason.replaceAll('_', ' ')})` : t('noJourney')}>
    {!state.data && !state.loading && !state.error && <p>{t('plannerEmpty')}</p>}
    {journeys.map((journey, index) => <article className="journey" key={journey.id}><h3>{t('option')} {index + 1}</h3>
      <p className="journey-summary"><strong>{clock(journey.departure_time)} – {clock(journey.arrival_time)}</strong> · {minutes(journey.duration_seconds)} min · {journey.transfers} {t(journey.transfers === 1 ? 'transfer' : 'transfers')}</p>
      {journey.legs.length ? <ol>{journey.legs.map((leg, legIndex) => <Leg key={`${journey.id}-${legIndex}`} leg={leg} />)}</ol> : <p>{t('sameStop')}</p>}
    </article>)}
    {state.data && <p className="muted">{t('scheduleBasis')}{state.data.updated_at ? ` · ${t('scheduleLoaded')} ${new Date(state.data.updated_at).toLocaleDateString()}` : ''}</p>}
  </ResourceState></section></div></div>;
}
