import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import ResourceState from '../components/ResourceState';
import { rememberTargetName, useTargetLabel } from '../hooks/useTargetLabel';
import { useI18n } from '../i18n';
import { lineLabel, stationLines } from '../services/lines';
import { complexIds, mergeComplexes } from '../services/complexes';
import { legHeadsigns, loadPatterns } from '../services/directions';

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
    {query.trim() && <ul className="row-list picker-results">{mergeComplexes(search.rows).slice(0, 8).map(station => <li key={station.id} className="row-item"><button type="button" className="row-main" onClick={() => onPick({ type: 'station', mode: 'subway', id: station.id, name: station.name })}><span className="row-text"><strong>{station.name}</strong></span><Bullets routes={station.routes} /></button></li>)}</ul>}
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

function useOutages(target) {
  const [items, setItems] = useState([]);
  const id = target?.mode === 'subway' && target?.type === 'station' ? target.id : null;
  useEffect(() => {
    if (!id) { setItems([]); return undefined; }
    let active = true;
    loadEquipment(id).then(result => { if (active) setItems((result?.equipment || []).filter(item => item.status === 'reported_outage')); });
    return () => { active = false; };
  }, [id]);
  return items;
}

// Elevator/escalator outages at the boarding and exit stations, folded by default. Nothing is shown when there are none.
function LegAccess({ leg }) {
  const { t } = useI18n();
  const boarding = useOutages(leg.from);
  const exit = useOutages(leg.to);
  const total = boarding.length + exit.length;
  if (!total) return null;
  const elevatorsOut = [...boarding, ...exit].filter(item => item.type === 'elevator').length;
  const label = elevatorsOut ? `${elevatorsOut} ${t(elevatorsOut === 1 ? 'elevatorUnit' : 'elevatorUnits')}` : `${total} ${t(total === 1 ? 'escalatorUnit' : 'escalatorUnits')}`;
  const group = (items, role, target) => items.length > 0 && <li><span className="muted">{t(role)} <Place target={target} /></span>
    {items.map(item => <div key={item.id} className="access-outage"><strong>{item.type === 'elevator' ? t('elevator') : t('escalator')} {t('outOfService')}</strong> · {item.description}{item.return_to_service_at ? ` · ${t('estimatedReturn')} ${new Date(item.return_to_service_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</div>)}</li>;
  return <details className="leg-access">
    <summary><span className="state-dot state-bad" aria-hidden="true" />♿ {label} {t('outOfService')}{elevatorsOut && total > elevatorsOut ? ` · +${total - elevatorsOut} ${t(total - elevatorsOut === 1 ? 'escalatorUnit' : 'escalatorUnits')}` : ''}</summary>
    <ul>{group(boarding, 'boardAt', leg.from)}{group(exit, 'exitAt', leg.to)}</ul>
  </details>;
}

function useHeadsigns(leg) {
  const [headsigns, setHeadsigns] = useState([]);
  useEffect(() => {
    if (leg.mode !== 'subway') return undefined;
    let active = true;
    loadPatterns().then(all => { if (active) setHeadsigns(legHeadsigns(all, leg)); });
    return () => { active = false; };
  }, [leg]);
  return headsigns;
}

// A walk between platforms of the same station complex (e.g. 14 St-Union Sq 6 -> N) is a transfer inside the station.
function inStation(leg) {
  return leg.mode === 'walk' && leg.from?.mode === 'subway' && leg.to?.mode === 'subway' && complexIds(leg.from.id).includes(leg.to.id);
}

// Pair each step with what follows it; in-station walks are folded into the transfer note of the ride before them.
function displayLegs(legs) {
  const items = [];
  legs.forEach((leg, index) => {
    if (inStation(leg) && items.length && items.at(-1).leg.mode !== 'walk') { items.at(-1).transferSeconds = leg.duration_seconds; return; }
    items.push({ leg, transferSeconds: 0 });
  });
  return items.map((item, index) => ({ ...item, next: items[index + 1]?.leg || null }));
}

function Leg({ leg, next, transferSeconds }) {
  const { t } = useI18n();
  const headsigns = useHeadsigns(leg);
  const walk = leg.mode === 'walk';
  const count = Array.isArray(leg.stop_ids) ? leg.stop_ids.length - 1 : 0;
  const name = item => (item.mode === 'bus' ? item.route_id : lineLabel(item.route_id));
  const bullet = (item, small) => <span className={`route${item.mode === 'bus' ? ' bus' : ''}${small ? ' small' : ''}`} data-route={item.mode === 'bus' ? undefined : lineLabel(item.route_id)}>{name(item)}</span>;
  if (walk) return <li><span className="route walk" aria-hidden="true">🚶</span><div className="grow">
    <strong>{t('walkTo')} <Place target={leg.to} /></strong>
    <small>{minutes(leg.duration_seconds)} min</small>
  </div></li>;
  const transfer = next && next.mode !== 'walk';
  return <li>{bullet(leg)}<div className="grow">
    <strong>{t(leg.mode === 'bus' ? 'takeBus' : 'takeSubway')} {name(leg)}</strong>
    {headsigns.length > 0 && <p className="leg-direction">{t('toward')} <strong>{headsigns.slice(0, 2).join(` ${t('or')} `)}</strong>{headsigns.length > 2 ? ` (+${headsigns.length - 2})` : ''}</p>}
    <ol className="leg-steps">
      <li className="leg-stop"><span className="leg-time">{clock(leg.departure_time)}</span><span>{t('getOnAt')} <strong><Place target={leg.from} /></strong></span></li>
      <li className="leg-ride">{count > 0 ? `${count} ${t(count === 1 ? 'stop' : 'stops')} · ` : ''}{minutes(leg.duration_seconds)} min</li>
      <li className={`leg-stop get-off${next ? ' is-transfer' : ''}`}><span className="leg-time">{clock(leg.arrival_time)}</span><span>{t('getOffAt')} <strong><Place target={leg.to} /></strong>
        {next && <span className="transfer-to">{transfer
          ? <>{t('transferTo')} {bullet(next, true)}{transferSeconds ? ` ${t('inStation')} · ${minutes(transferSeconds)} min ${t('walk')}` : ''}</>
          : <>{t('thenWalkTo')} <strong><Place target={next.to} /></strong></>}</span>}</span></li>
    </ol>
    {leg.mode === 'subway' && <LegAccess leg={leg} />}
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
      const data = await api('/journeys', { method: 'POST', signal: AbortSignal.timeout(120000), body: JSON.stringify({ origin: { type: origin.type, mode: origin.mode, id: origin.id }, destination: { type: destination.type, mode: destination.mode, id: destination.id }, departure_time: when.toISOString(), modes, optimization: 'fewest_transfers' }) });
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
    {state.loading && modes.includes('bus') && <p className="muted">{t('busPlanSlow')}</p>}
    {!state.data && !state.loading && !state.error && <p>{t('plannerEmpty')}</p>}
    {journeys.map((journey, index) => <article className="journey" key={journey.id}><h3>{t('option')} {index + 1}</h3>
      <p className="journey-summary"><strong>{clock(journey.departure_time)} – {clock(journey.arrival_time)}</strong> · {minutes(journey.duration_seconds)} min · {journey.transfers} {t(journey.transfers === 1 ? 'transfer' : 'transfers')}</p>
      {journey.legs.length ? <ol>{displayLegs(journey.legs).map((item, legIndex) => <Leg key={`${journey.id}-${legIndex}`} {...item} />)}</ol> : <p>{t('sameStop')}</p>}
    </article>)}
    {state.data && <p className="muted">{t('scheduleBasis')}{state.data.updated_at ? ` · ${t('scheduleLoaded')} ${new Date(state.data.updated_at).toLocaleDateString()}` : ''}</p>}
  </ResourceState></section></div></div>;
}
