import React from 'react';
import { useI18n } from '../i18n';

const MAX_RESULTS = 8;

// Express variants (FX = diamond F, 6X, 7X) share the local line's bullet on station lists.
export const stationLines = routes => [...new Set((routes || []).map(route => /^[0-9A-Z]X$/.test(route) ? route[0] : route))];

export function StationRow({ station, selected, onSelect, meta }) {
  return <button type="button" className="row-main" aria-pressed={selected} onClick={() => onSelect(station.id)}>
    <span className="row-text"><strong>{station.name}</strong>{meta && <small>{meta}</small>}</span>
    <span className="bullets" aria-label={`Lines ${stationLines(station.routes).join(', ')}`}>{stationLines(station.routes).map(route => <span key={route} className="route small" data-route={route} aria-hidden="true">{route}</span>)}</span>
  </button>;
}

// Search-only finder: results appear while typing instead of listing every station.
export default function StationSearch({ query, onChange, stations, selected, onSelect, loading, error, onRetry }) {
  const { t } = useI18n();
  const q = query.trim().toLowerCase();
  const results = q ? stations.filter(item => `${item.name} ${item.routes.join(' ')}`.toLowerCase().includes(q)).slice(0, MAX_RESULTS) : [];
  return <section className="panel list-panel search-panel" role="search">
    <label htmlFor="station-search" className="visually-hidden">{t('findStation')}</label>
    <div className="search-box"><span aria-hidden="true">⌕</span><input id="station-search" type="search" value={query} autoComplete="off" onChange={event => onChange(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') onChange(''); }} placeholder={t('searchStationsPlaceholder')} disabled={loading || Boolean(error)} /></div>
    {loading && <p role="status" className="muted">{t('loading')}</p>}
    {error && <div className="state-message"><p className="error" role="alert">{error}</p><button type="button" onClick={onRetry}>{t('retry')}</button></div>}
    {q && !loading && !error && (results.length
      ? <ul className="row-list" aria-label={t('searchResults')}>{results.map(item => <li key={item.id} className="row-item"><StationRow station={item} selected={selected === item.id} onSelect={onSelect} /></li>)}</ul>
      : <p className="muted">{t('noStationsMatch')}</p>)}
  </section>;
}
