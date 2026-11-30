import React from 'react';
import { useApiResource } from '../hooks/useApiResource';
import { lineLabel, stationLines } from '../services/lines';
import { useI18n } from '../i18n';

const severity = { disruption: 0, unknown: 1, normal: 2 };

// Line status and elevator/escalator info for the selected station.
// Only real disruptions are flagged; unknown status is not shown as a problem.
export default function StationStatus({ station }) {
  const { t } = useI18n();
  const status = useApiResource('/service-status?mode=subway');
  const equipment = useApiResource(`/stations/${encodeURIComponent(station.id)}/equipment`);
  const lines = stationLines(station.routes);
  const byLine = {};
  for (const item of status.data?.statuses || []) {
    const id = lineLabel(item.route_id);
    if (!lines.includes(id)) continue;
    if (!byLine[id] || (severity[item.status] ?? 1) < (severity[byLine[id].status] ?? 1)) byLine[id] = item;
  }
  const disrupted = lines.filter(id => byLine[id]?.status === 'disruption');
  const calm = lines.filter(id => !disrupted.includes(id));
  const items = [...(equipment.data?.equipment || [])].sort((a, b) => (a.status === 'reported_outage' ? 0 : 1) - (b.status === 'reported_outage' ? 0 : 1));
  const outages = items.filter(item => item.status === 'reported_outage').length;
  const bullet = id => <span key={id} className="route small" data-route={id}>{id}</span>;
  return <section className="panel list-panel station-status" aria-labelledby="station-status-heading">
    <h2 id="station-status-heading">{t('stationStatus')}</h2>
    <ul className="row-list">
      {disrupted.map(id => <li key={id} className="row-item info-row status-disruption"><span className="route" data-route={id}>{id}</span><div className="row-text grow"><strong>{t('disruptionReported')}</strong><small>{t('seeAlertsAbove')}</small></div><span className="state-dot state-bad" aria-hidden="true" /></li>)}
      {calm.length > 0 && <li className="row-item info-row"><span className="bullets start" aria-hidden="true">{calm.map(bullet)}</span><div className="row-text grow"><strong>{status.error && !status.data ? t('lineStatusUnavailable') : status.loading && !status.data ? t('loading') : t('noReportedIssues')}</strong></div>{status.data && <span className="state-dot state-ok" aria-hidden="true" />}</li>}
    </ul>
    <details className="equipment-details" open={outages > 0}>
      <summary><strong>{t('equipment')}</strong> <span className="muted">{equipment.loading && !equipment.data ? t('loading') : equipment.error && !equipment.data ? t('unavailable') : outages ? `${outages} ${t(outages === 1 ? 'outageOne' : 'outageMany')}` : items.length ? t('allWorking') : t('noEquipmentData')}</span></summary>
      {equipment.error && !equipment.data && <div className="state-message"><p className="error" role="alert">{equipment.error}</p><button type="button" onClick={equipment.reload}>{t('retry')}</button></div>}
      {items.length > 0 && <ul className="row-list">{items.map(item => <li className="row-item info-row" key={item.id}><span className={`state-dot state-${item.status === 'operational' ? 'ok' : item.status === 'reported_outage' ? 'bad' : 'unknown'}`} aria-hidden="true" /><div className="row-text grow"><strong>{item.type === 'elevator' ? t('elevator') : t('escalator')} · {item.status === 'operational' ? t('working') : item.status === 'reported_outage' ? t('outOfService') : t('unknown')}</strong><small>{item.description}</small>{item.return_to_service_at && <small>{t('estimatedReturn')}: {new Date(item.return_to_service_at).toLocaleString()}</small>}</div></li>)}</ul>}
      {equipment.data && !items.length && <p className="muted">{equipment.data.coverage === 'complete' ? t('noEquipment') : t('noEquipmentRecords')}</p>}
    </details>
  </section>;
}
