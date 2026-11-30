import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { lineLabel, stationLines } from '../services/lines';
import { useI18n } from '../i18n';

const severity = { disruption: 0, unknown: 1, normal: 2 };

// Line status and elevator/escalator info for the selected station.
// Only real disruptions are flagged; unknown status is not shown as a problem.
export default function StationStatus({ station }) {
  const { t } = useI18n();
  const status = useApiResource('/service-status?mode=subway');
  const memberKey = (station.memberIds?.length ? station.memberIds : [station.id]).join(',');
  const [equipmentItems, setEquipmentItems] = useState([]);
  // A merged complex has several platforms; collect equipment from all of them.
  useEffect(() => {
    let active = true;
    setEquipmentItems([]);
    Promise.all(memberKey.split(',').map(id => api(`/stations/${encodeURIComponent(id)}/equipment`).catch(() => null)))
      .then(results => {
        if (!active) return;
        const seen = new Map();
        for (const item of results.flatMap(data => data?.equipment || [])) seen.set(item.id, item);
        setEquipmentItems([...seen.values()]);
      });
    return () => { active = false; };
  }, [memberKey]);
  const lines = stationLines(station.routes);
  const byLine = {};
  for (const item of status.data?.statuses || []) {
    const id = lineLabel(item.route_id);
    if (!lines.includes(id)) continue;
    if (!byLine[id] || (severity[item.status] ?? 1) < (severity[byLine[id].status] ?? 1)) byLine[id] = item;
  }
  const disrupted = lines.filter(id => byLine[id]?.status === 'disruption');
  // Only items that need attention are listed; working or unknown equipment is not shown.
  const outages = equipmentItems.filter(item => item.status === 'reported_outage');
  if (!disrupted.length && !outages.length) return null;
  const parts = [disrupted.length && `${disrupted.length} ${t(disrupted.length === 1 ? 'lineDisrupted' : 'linesDisrupted')}`, outages.length && `${outages.length} ${t('equipmentOut')}`].filter(Boolean);
  return <details className="panel list-panel station-status">
    <summary><h2><span aria-hidden="true">⚠</span> {t('stationStatus')}</h2><span className="muted">{parts.join(' · ')}</span><span className="muted fold-hint">{t('show')}</span></summary>
    <ul className="row-list">
      {disrupted.map(id => <li key={id} className="row-item info-row status-disruption"><span className="route" data-route={id}>{id}</span><div className="row-text grow"><strong>{t('disruptionReported')}</strong><small>{t('seeAlertsAbove')}</small></div><span className="state-dot state-bad" aria-hidden="true" /></li>)}
      {outages.map(item => <li className="row-item info-row" key={item.id}><span className="state-dot state-bad" aria-hidden="true" /><div className="row-text grow"><strong>{item.type === 'elevator' ? t('elevator') : t('escalator')} · {t('outOfService')}</strong><small>{item.description}</small>{item.return_to_service_at && <small>{t('estimatedReturn')}: {new Date(item.return_to_service_at).toLocaleString()}</small>}</div></li>)}
    </ul>
  </details>;
}
