import React, { useEffect, useMemo, useState } from 'react';
import { StationRow } from './StationSearch';
import { useI18n } from '../i18n';

const COUNT = 5;
const WALK_METERS_PER_MIN = 80;

function distanceMeters(a, b) {
  const rad = value => value * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

function formatDistance(meters, t) {
  const miles = meters / 1609.34;
  const distance = miles < 0.1 ? `${Math.round(meters * 3.281 / 10) * 10} ft` : `${miles.toFixed(miles < 10 ? 1 : 0)} mi`;
  return miles > 3 ? distance : `${distance} · ${Math.max(1, Math.round(meters / WALK_METERS_PER_MIN))} ${t('minWalk')}`;
}

export default function NearbyStations({ stations, selected, onSelect }) {
  const { t } = useI18n();
  const [position, setPosition] = useState(null);
  const [status, setStatus] = useState(() => (typeof navigator !== 'undefined' && navigator.geolocation ? 'idle' : 'unsupported'));
  function locate() {
    if (!navigator.geolocation) { setStatus('unsupported'); return; }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      result => { setPosition({ latitude: result.coords.latitude, longitude: result.coords.longitude }); setStatus('ready'); },
      error => setStatus(error.code === 1 ? 'denied' : 'error'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }
  // Only locate automatically when the browser already has permission; never prompt on page load.
  useEffect(() => {
    let active = true;
    navigator.permissions?.query({ name: 'geolocation' }).then(result => { if (active && result.state === 'granted') locate(); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const nearest = useMemo(() => !position ? [] : stations
    .filter(item => Number.isFinite(item.latitude) && Number.isFinite(item.longitude))
    .map(item => ({ station: item, meters: distanceMeters(position, item) }))
    .sort((a, b) => a.meters - b.meters).slice(0, COUNT), [position, stations]);
  return <section className="panel list-panel" aria-labelledby="nearby-heading">
    <div className="panel-heading"><h2 id="nearby-heading">{t('nearby')}</h2>{position && <button type="button" className="link-button" onClick={locate} disabled={status === 'locating'}>{t('refresh')}</button>}</div>
    {!position && <>
      <button type="button" className="locate-button" onClick={locate} disabled={status === 'locating' || status === 'unsupported'}><span aria-hidden="true">◎</span> {status === 'locating' ? t('locating') : t('useMyLocation')}</button>
      {status === 'denied' && <p className="muted" role="status">{t('locationDenied')}</p>}
      {(status === 'error' || status === 'unsupported') && <p className="muted" role="status">{t('locationUnavailable')}</p>}
    </>}
    {nearest.length > 0 && <ul className="row-list">{nearest.map(({ station, meters }) => <li key={station.id} className="row-item"><StationRow station={station} selected={selected === station.id} onSelect={onSelect} meta={formatDistance(meters, t)} /></li>)}</ul>}
  </section>;
}
