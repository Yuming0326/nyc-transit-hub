import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import ResourceState from '../components/ResourceState';
import { rememberTargetName, useTargetLabel } from '../hooks/useTargetLabel';
import { useI18n } from '../i18n';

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
    <input id={id} value={query} onChange={event => setQuery(event.target.value)} placeholder={t('searchStationsHint')} autoComplete="off" />
    <SearchStatus state={search} />
    <div className="choice-list compact">{search.rows.slice(0, 8).map(station => <button type="button" key={station.id} onClick={() => onPick({ type: 'station', mode: 'subway', id: station.id, name: station.name })}>{station.name}<span>{station.routes?.join(' · ')}</span></button>)}</div>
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
    <input id={id} value={routeQuery} onChange={event => setRouteQuery(event.target.value)} placeholder={t('busRouteHint')} autoComplete="off" />
    <SearchStatus state={routes} />
    {routeQuery.trim() && !routes.loading && !routes.error && !routes.rows.length && <p className="muted">{t('noRoutes')}</p>}
    <div className="choice-list compact">{routes.rows.slice(0, 8).map(row => <button type="button" key={row.id} onClick={() => { setRoute(row); setStopQuery(''); }}><strong>{row.short_name || row.id}</strong><span>{row.name}</span></button>)}</div>
  </>;
  return <>
    <p className="selection-chip">{t('busRoute')}: <strong>{route.short_name || route.id}</strong> <button type="button" aria-label={t('changeRoute')} onClick={() => setRoute(null)}>×</button></p>
    <input id={id} value={stopQuery} onChange={event => setStopQuery(event.target.value)} placeholder={t('busStopHint')} autoComplete="off" aria-label={t('busStopHint')} />
    <SearchStatus state={stops} />
    {!stops.loading && !stops.error && !stops.rows.length && <p className="muted">{t('noStops')}</p>}
    <div className="choice-list compact">{stops.rows.slice(0, 12).map(stop => <button type="button" key={stop.id} onClick={() => onPick({ type: 'stop', mode: 'bus', id: stop.id, name: stop.name })}>{stop.name}<span>{stop.id}</span></button>)}</div>
  </>;
}

function TargetPicker({ id, label, value, onChange }) {
  const { t } = useI18n();
  const [kind, setKind] = useState('subway');
  function pick(target) { rememberTargetName(target, target.name); onChange(target); }
  return <fieldset className="target-picker"><legend>{label}</legend>
    {value ? <p className="selection-chip"><span><small>{t(value.mode === 'bus' ? 'busStop' : 'subwayStation')}</small><strong>{value.name}</strong></span> <button type="button" aria-label={`${t('clear')} ${label}`} onClick={() => onChange(null)}>×</button></p> : <>
      <div className="segmented small" role="group" aria-label={`${label}: ${t('transitMode')}`}>{['subway', 'bus'].map(mode => <button type="button" key={mode} aria-pressed={kind === mode} onClick={() => setKind(mode)}>{t(mode === 'bus' ? 'busStop' : 'subwayStation')}</button>)}</div>
      <label htmlFor={id} className="visually-hidden">{label}</label>
      {kind === 'subway' ? <SubwayPicker id={id} onPick={pick} /> : <BusPicker id={id} onPick={pick} />}
    </>}
  </fieldset>;
}

function Place({ target }) {
  const label = useTargetLabel(target?.id ? target : null);
  return <>{target?.id ? label.name : '—'}</>;
}

function Leg({ leg }) {
  const { t } = useI18n();
  const walk = leg.mode === 'walk';
  const badge = walk ? <span className="route walk" aria-hidden="true">🚶</span> : <span className={`route${leg.mode === 'bus' ? ' bus' : ''}`}>{leg.route_id}</span>;
  return <li>{badge}<div>
    <strong>{walk ? <>{t('walkTo')} <Place target={leg.to} /></> : <>{t(leg.mode === 'bus' ? 'takeBus' : 'takeSubway')} {leg.route_id}</>}</strong>
    <small>{walk ? `${minutes(leg.duration_seconds)} min` : <>{clock(leg.departure_time)} <Place target={leg.from} /> → {clock(leg.arrival_time)} <Place target={leg.to} />{Array.isArray(leg.stop_ids) && leg.stop_ids.length > 1 ? ` · ${leg.stop_ids.length - 1} ${t('stops')}` : ''}</>}</small>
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
  return <div className="feature-grid"><form className="panel" onSubmit={plan} noValidate><h2>{t('planJourney')}</h2><p className="muted">{t('plannerNote')}</p>
    <TargetPicker id="origin" label={t('origin')} value={origin} onChange={setOrigin} />
    <button type="button" className="swap-button" onClick={() => { setOrigin(destination); setDestination(origin); }} disabled={!origin && !destination}><span aria-hidden="true">⇅</span> {t('swap')}</button>
    <TargetPicker id="destination" label={t('destination')} value={destination} onChange={setDestination} />
    <fieldset className="mode-options"><legend>{t('useModes')}</legend>
      <label><input type="checkbox" checked={endpointModes.has('subway') || allowSubway} disabled={endpointModes.has('subway')} onChange={event => setAllowSubway(event.target.checked)} /> {t('subway')}</label>
      <label><input type="checkbox" checked={endpointModes.has('bus') || allowBus} disabled={endpointModes.has('bus')} onChange={event => setAllowBus(event.target.checked)} /> {t('bus')}</label>
    </fieldset>
    <label htmlFor="departure">{t('departure')}</label><input id="departure" type="datetime-local" value={departure} onChange={event => setDeparture(event.target.value)} required />
    <button className="primary" aria-disabled={state.loading} type="submit">{state.loading ? t('planning') : t('findJourneys')}</button>
  </form><section className="panel" aria-live="polite" aria-busy={state.loading}><h2>{t('journeyOptions')}</h2><ResourceState {...state} empty={Boolean(state.data) && !journeys.length} emptyMessage={state.data?.no_path_reason === 'no_service_in_window' ? t('noServiceInWindow') : state.data?.no_path_reason ? `${t('noJourney')} (${state.data.no_path_reason.replaceAll('_', ' ')})` : t('noJourney')}>
    {!state.data && !state.loading && !state.error && <p>{t('plannerEmpty')}</p>}
    {journeys.map((journey, index) => <article className="journey" key={journey.id}><h3>{t('option')} {index + 1}</h3>
      <p className="journey-summary"><strong>{clock(journey.departure_time)} – {clock(journey.arrival_time)}</strong> · {minutes(journey.duration_seconds)} min · {journey.transfers} {t(journey.transfers === 1 ? 'transfer' : 'transfers')}</p>
      {journey.legs.length ? <ol>{journey.legs.map((leg, legIndex) => <Leg key={`${journey.id}-${legIndex}`} leg={leg} />)}</ol> : <p>{t('sameStop')}</p>}
    </article>)}
    {state.data && <p className="muted">{t('scheduleBasis')}{state.data.updated_at ? ` · ${t('updated')} ${new Date(state.data.updated_at).toLocaleString()}` : ''}</p>}
  </ResourceState></section></div>;
}
