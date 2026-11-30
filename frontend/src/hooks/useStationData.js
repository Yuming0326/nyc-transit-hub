import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

const REFRESH_INTERVAL = 30000;
const REQUEST_TIMEOUT = 45000;
const initialState = { data: null, error: '', loading: true };

// A merged station complex has several platforms (memberIds); their arrivals are combined.
async function fetchArrivals(station, options) {
  const ids = station.memberIds?.length ? station.memberIds : [station.id];
  const results = await Promise.all(ids.map(id => api(`/stations/${encodeURIComponent(id)}/arrivals`, options)));
  if (results.length === 1) return results[0];
  if (results.some(data => !Array.isArray(data?.arrivals))) return {};
  const arrivals = results.flatMap((data, index) => data.arrivals.map(item => ({ ...item, id: `${ids[index]}:${item.id}` })));
  const times = results.map(data => data.updated_at).filter(Boolean).sort();
  return { ...results[0], arrivals, updated_at: times[0] || results[0].updated_at };
}

export function useStationData(station) {
  const [arrivals, setArrivals] = useState(initialState);
  const [alerts, setAlerts] = useState(initialState);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const refreshRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let refreshTimer;
    let pending = false;

    async function load(request, field, setState, selectRows) {
      setState(previous => ({ ...previous, error: '', loading: true }));
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT);
      const signal = AbortSignal.any([controller.signal, timeout]);
      try {
        const data = await request({ signal });
        if (!Array.isArray(data?.[field])) {
          throw new Error(`Invalid ${field} response.`);
        }
        if (!controller.signal.aborted) {
          setState({ data: { ...data, [field]: selectRows(data[field]) }, error: '', loading: false });
          return true;
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = timeout.aborted ? 'Request timed out. Please retry.' : error.message;
          setState(previous => ({ ...previous, error: message, loading: false }));
        }
      }
      return false;
    }

    async function refresh() {
      if (pending || controller.signal.aborted) return;
      clearTimeout(refreshTimer);
      pending = true;
      const results = await Promise.all([
        load(options => fetchArrivals(station, options), 'arrivals', setArrivals, rows => rows),
        load(options => api('/alerts', options), 'alerts', setAlerts, rows => rows.filter(alert =>
          alert.route_ids.length === 0 || alert.route_ids.some(route => station.routes.includes(route))
        )),
      ]);
      if (!controller.signal.aborted && results.every(Boolean)) {
        setLastRefreshed(new Date().toISOString());
      }
      pending = false;
      if (!controller.signal.aborted) refreshTimer = setTimeout(refresh, REFRESH_INTERVAL);
    }

    refreshRef.current = refresh;
    refresh();
    return () => {
      clearTimeout(refreshTimer);
      controller.abort();
      refreshRef.current = null;
    };
  }, [station]);

  return { arrivals, alerts, lastRefreshed, refresh: () => refreshRef.current?.() };
}
