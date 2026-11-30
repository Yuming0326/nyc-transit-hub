import React from 'react';

const LIMIT = 10;
// Express variants (FX = diamond F, 6X, 7X) are shown as the regular line.
const line = id => (/^[0-9A-Z]X$/.test(id || '') ? id[0] : id);

function formatRefreshedAt(value) {
  if (!value) return 'time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'time unavailable' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

function minutesAway(value) {
  const arrivalTime = new Date(value).getTime();
  if (Number.isNaN(arrivalTime)) return '—';
  const minutes = Math.max(0, Math.ceil((arrivalTime - Date.now()) / 60000));
  return minutes === 0 ? 'Now' : `${minutes} min`;
}

function clock(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const sortTime = value => { const time = Date.parse(value); return Number.isNaN(time) ? Infinity : time; };

function Chips({ label, value, options, onChange, render }) {
  return <div className="chips" role="group" aria-label={label}>
    <button type="button" className="chip" aria-pressed={value === ''} onClick={() => onChange('')}>All</button>
    {options.map(option => <button type="button" key={option} className="chip" aria-pressed={value === option} onClick={() => onChange(option)}>{render ? render(option) : option}</button>)}
  </div>;
}

export default function ArrivalBoard({ data, error, loading, lastRefreshed, refreshing, refresh }) {
  const [route, setRoute] = React.useState('');
  const [direction, setDirection] = React.useState('');
  const now = Date.now();
  const upcoming = (data?.arrivals ?? [])
    .filter(arrival => !(Date.parse(arrival.arrival_time) <= now))
    .sort((a, b) => sortTime(a.arrival_time) - sortTime(b.arrival_time));
  const routes = [...new Set(upcoming.map(item => line(item.route_id)).filter(Boolean))].sort();
  const directions = [...new Set(upcoming.map(item => item.direction).filter(Boolean))];
  const activeRoute = routes.includes(route) ? route : '';
  const activeDirection = directions.includes(direction) ? direction : '';
  const matching = upcoming.filter(item => (!activeRoute || line(item.route_id) === activeRoute) && (!activeDirection || item.direction === activeDirection));
  const arrivals = matching.slice(0, LIMIT);
  const sourceLabel = data?.source === 'mta' ? 'Live MTA data' : data?.source === 'demo' ? 'Demo data' : '';
  const sourceClass = data?.source === 'mta' ? 'source-live' : 'source-demo';
  return <section className="panel arrivals-panel"><div className="panel-heading"><h2>Next trains</h2><button className="refresh-button" type="button" onClick={refresh} disabled={loading || refreshing}>{(loading || refreshing) && data ? 'Refreshing…' : 'Refresh'}</button></div>
    {loading && !data && <p role="status">Loading arrivals…</p>}
    {loading && data && <p role="status" className="muted">Refreshing arrivals…</p>}
    {error && <p role="alert" className="error">{error} {data && 'Showing predictions from the last successful response.'}</p>}
    {data && <>
      {(routes.length > 1 || directions.length > 1) && <div className="filter-bar">
        {routes.length > 1 && <Chips label="Filter by line" value={activeRoute} options={routes} onChange={setRoute} render={item => <span className="route small" data-route={item}>{item}</span>} />}
        {directions.length > 1 && <Chips label="Filter by direction" value={activeDirection} options={directions} onChange={setDirection} />}
      </div>}
      <ol className="arrivals">{arrivals.map(arrival => <li className="arrival" key={arrival.id}><span className="route" data-route={line(arrival.route_id)}>{line(arrival.route_id)}</span><div><strong>{arrival.destination}</strong><small>{arrival.direction}</small></div><span className="eta"><b>{minutesAway(arrival.arrival_time)}</b><small>{clock(arrival.arrival_time)}</small></span></li>)}</ol>
      {!upcoming.length && <p>{error ? 'No upcoming arrivals in the last successful response.' : 'No upcoming arrivals.'}</p>}
      {upcoming.length > 0 && !matching.length && <p>No upcoming trains match this filter.</p>}
      {matching.length > LIMIT && <p className="muted">Showing the next {LIMIT} of {matching.length} predicted trains.</p>}
    </>}
    <p className="muted source-line">{sourceLabel && <span className={`source-label ${sourceClass}`}><span className="status-dot" aria-hidden="true" />{sourceLabel}</span>}<span>Updated {lastRefreshed ? <time dateTime={lastRefreshed}>{formatRefreshedAt(lastRefreshed)}</time> : '—'} · refreshes every 30 s</span></p>
  </section>;
}
