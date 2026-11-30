import React from 'react';

// Express variants (FX = diamond F, 6X, 7X) are shown as the regular line.
const line = id => (/^[0-9A-Z]X$/.test(id || '') ? id[0] : id);

// Compact banner that sits above arrivals so disruptions are seen first.
export default function ServiceAlerts({ data, error, loading }) {
  const alerts = Array.isArray(data?.alerts) ? data.alerts : [];
  const hasAlerts = alerts.length > 0;
  const lines = [...new Set(alerts.flatMap(alert => (Array.isArray(alert?.route_ids) ? alert.route_ids : []).map(line)))];
  const errorLine = error && <p role="alert" className="error">{error} {data && 'Showing the last successful response.'}</p>;
  // Folded by default so train times stay above the fold; the summary still shows which lines are affected.
  if (hasAlerts) return <details className="panel alerts-panel has-alerts">
    <summary><h2><span aria-hidden="true">⚠</span> {alerts.length} service alert{alerts.length === 1 ? '' : 's'}</h2><span className="bullets">{lines.map(route => <span key={route} className="route small" data-route={route}>{route}</span>)}</span><span className="muted fold-hint">Show</span></summary>
    {errorLine}
    {alerts.map((alert, index) => {
      const routeIds = Array.isArray(alert?.route_ids) ? [...new Set(alert.route_ids.map(line))] : [];
      return <details className="alert" key={alert?.id || `${alert?.header || 'alert'}-${index}`}>
        <summary><span className="bullets">{routeIds.map(route => <span key={route} className="route small" data-route={route}>{route}</span>)}</span><strong>{alert?.header || 'Service alert'}</strong></summary>
        <p>{alert?.description || 'No description available.'}</p><small>Routes: {routeIds.length ? routeIds.join(', ') : 'No route specified'}</small>
      </details>;
    })}
  </details>;
  return <section className="panel alerts-panel" aria-labelledby="alerts-heading">
    <h2 id="alerts-heading"><span aria-hidden="true">✓</span> Service alerts</h2>
    {loading && !data && <p role="status">Loading service alerts…</p>}
    {errorLine}
    {data && <p className="muted">{error ? 'No alerts in the last successful response.' : 'No active service alerts for these routes.'}</p>}
  </section>;
}
