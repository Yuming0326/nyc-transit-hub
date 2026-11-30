import React from 'react';
import ArrivalBoard from '../components/ArrivalBoard';
import ServiceAlerts from '../components/ServiceAlerts';
import StationStatus from '../components/StationStatus';
import { useStationData } from '../hooks/useStationData';

export default function StationPage({ station }) {
  const { arrivals, alerts, lastRefreshed, refresh } = useStationData(station);
  return <div className="station-stack">
    <ServiceAlerts {...alerts} />
    <ArrivalBoard key={station.id} {...arrivals} lastRefreshed={lastRefreshed} refreshing={alerts.loading} refresh={refresh} />
    <StationStatus station={station} />
  </div>;
}
