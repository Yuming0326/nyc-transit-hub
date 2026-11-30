import React, { useState } from 'react';
import ArrivalBoard from '../components/ArrivalBoard';
import ServiceAlerts from '../components/ServiceAlerts';
import SchedulePanel from '../components/SchedulePanel';
import StationStatus from '../components/StationStatus';
import { useStationData } from '../hooks/useStationData';
import { useI18n } from '../i18n';

export default function StationPage({ station }) {
  const { t } = useI18n();
  const { arrivals, alerts, lastRefreshed, refresh } = useStationData(station);
  const [timetableOpen, setTimetableOpen] = useState(false);
  return <div className="station-stack">
    <ServiceAlerts {...alerts} />
    <ArrivalBoard key={station.id} {...arrivals} lastRefreshed={lastRefreshed} refreshing={alerts.loading} refresh={refresh} />
    <StationStatus station={station} />
    <details className="panel timetable" onToggle={event => setTimetableOpen(event.currentTarget.open)}>
      <summary><strong>{t('fullTimetable')}</strong><span className="muted">{t('timetableNote')}</span></summary>
      {timetableOpen && <SchedulePanel station={station} />}
    </details>
  </div>;
}
