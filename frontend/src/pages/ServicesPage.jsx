import React, { useState } from 'react';
import { useApiResource } from '../hooks/useApiResource';
import ResourceState from '../components/ResourceState';
import { useI18n } from '../i18n';
import { lineLabel, stationLines } from '../services/lines';

export default function ServicesPage({ station }) {
  const { t } = useI18n();
  const [mode, setMode] = useState('subway');
  const status = useApiResource(`/service-status?mode=${mode}`);
  const equipment = useApiResource(station ? `/stations/${encodeURIComponent(station.id)}/equipment` : null, { enabled: Boolean(station) });
  const statuses = status.data?.statuses || [];
  const items = equipment.data?.equipment || [];
  const order = { disruption: 0, unknown: 1, normal: 2 };
  // F and FX (6/6X, 7/7X) share one row; the worse status wins.
  const merged = Object.values(statuses.reduce((rows, item) => {
    const id = mode === 'bus' ? item.route_id : lineLabel(item.route_id);
    const current = rows[id];
    if (!current || (order[item.status] ?? 1) < (order[current.status] ?? 1)) rows[id] = { ...item, route_id: id };
    return rows;
  }, {}));
  const sorted = [...merged].sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1) || String(a.route_id).localeCompare(String(b.route_id), undefined, { numeric: true }));
  const disrupted = merged.filter(item => item.status === 'disruption').length;
  const statusText = item => item.status === 'normal' ? t('goodService') : item.status === 'disruption' ? t('disruption') : t('unknown');
  return <div className="dash"><div className="dash-side">
    <section className="panel station-header compact-header"><div><p className="eyebrow">{t('selectedStation')}</p><h2 className="station-title">{station ? station.name : t('noStationSelected')}</h2>{station && <div className="bullets" aria-hidden="true">{stationLines(station.routes).map(route => <span key={route} className="route" data-route={route}>{route}</span>)}</div>}</div></section>
    <section className="panel list-panel"><div className="panel-heading"><h2>{t('equipment')}</h2><button type="button" className="link-button" onClick={equipment.reload} disabled={!station || equipment.loading}>{t('refresh')}</button></div>
      <p className="muted">{t('coverage')}: {equipment.data?.coverage || t('unknown')}. {t('unknownNotAccessible')}</p>
      {!station ? <p>{t('pickStationFirst')}</p> : <ResourceState {...equipment} onRetry={equipment.reload} empty={Boolean(equipment.data) && !items.length} emptyMessage={equipment.data?.coverage === 'complete' ? t('noEquipment') : t('noEquipmentRecords')}>
        <ul className="row-list">{items.map(item => <li className="row-item info-row" key={item.id}><span className={`state-dot state-${item.status === 'operational' ? 'ok' : item.status === 'reported_outage' ? 'bad' : 'unknown'}`} aria-hidden="true" /><div className="row-text grow"><strong>{item.type === 'elevator' ? t('elevator') : t('escalator')} · {String(item.status).replaceAll('_', ' ')}</strong><small>{item.description}</small>{item.return_to_service_at && <small>{t('estimatedReturn')}: {new Date(item.return_to_service_at).toLocaleString()}</small>}</div></li>)}</ul>
      </ResourceState>}
    </section>
  </div><div className="dash-main">
    <section className={`panel alerts-panel${disrupted ? ' has-alerts' : ''}`}><h2><span aria-hidden="true">{disrupted ? '⚠' : '✓'}</span> {status.data ? (disrupted ? `${disrupted} ${t(disrupted === 1 ? 'lineDisrupted' : 'linesDisrupted')}` : t('allGoodService')) : t('serviceStatus')}</h2></section>
    <section className="panel"><div className="panel-heading"><h2>{t('serviceStatus')}</h2><button type="button" className="refresh-button" onClick={status.reload} disabled={status.loading}>{t('refresh')}</button></div>
      <div className="chips" role="group" aria-label={t('transitMode')}>{['subway', 'bus'].map(value => <button type="button" className="chip" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{t(value)}</button>)}</div>
      <ResourceState {...status} onRetry={status.reload} empty={Boolean(status.data) && !statuses.length} emptyMessage={t('noStatusRecords')}>
        <ul className="row-list status-list">{sorted.map(item => <li className={`row-item info-row status-${item.status}`} key={item.route_id}><span className={`route${mode === 'bus' ? ' bus' : ''}`} data-route={mode === 'bus' ? undefined : item.route_id}>{item.route_id}</span><div className="row-text grow"><strong>{statusText(item)}</strong><small>{t('basis')}: {item.basis?.replaceAll('_', ' ') || t('notSupplied')}</small></div><span className={`state-dot state-${item.status === 'normal' ? 'ok' : item.status === 'disruption' ? 'bad' : 'unknown'}`} aria-hidden="true" /></li>)}</ul>
      </ResourceState>
      {status.data && <p className="muted source-line">{t('source')}: {status.data.source || t('unknown')} · {t('updated')}: {status.data.updated_at ? new Date(status.data.updated_at).toLocaleString() : t('unknown')}</p>}
    </section>
  </div></div>;
}
