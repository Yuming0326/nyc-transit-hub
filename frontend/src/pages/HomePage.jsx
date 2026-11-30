import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import StationSearch from '../components/StationSearch';
import StationPage from './StationPage';
import { api } from '../services/api';
import { auth, logIn, logOut } from '../services/firebase';

export default function HomePage() {
  const [stations, setStations] = useState([]);
  const [selected, setSelected] = useState('R20');
  const [query, setQuery] = useState('');
  const [transitMode, setTransitMode] = useState('loading');
  const [stationRequest, setStationRequest] = useState(0);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState('');
  const [error, setError] = useState('');
  const [user, setUser] = useState(null);
  // Until Firebase restores (or rules out) a saved session, don't show signed-out UI.
  const [authReady, setAuthReady] = useState(!auth);
  const [favorites, setFavorites] = useState([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesError, setFavoritesError] = useState('');
  const [favoritesRequest, setFavoritesRequest] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setTransitMode('loading');
    api('/health', { signal })
      .then(data => {
        if (!controller.signal.aborted) {
          setTransitMode(['live', 'demo'].includes(data?.transit_mode) ? data.transit_mode : 'unknown');
        }
      })
      .catch(() => { if (!controller.signal.aborted) setTransitMode('unknown'); });
    return () => controller.abort();
  }, [stationRequest]);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setStationsLoading(true);
    setStationsError('');
    api('/stations', { signal })
      .then(data => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.stations)) throw new Error('Invalid stations response');
        const nextStations = data.stations
          .filter(station => station && station.id && station.name)
          .map(station => ({ ...station, routes: Array.isArray(station.routes) ? station.routes : [] }));
        setStations(nextStations);
        setSelected(current => nextStations.some(station => station.id === current) ? current : (nextStations[0]?.id || ''));
      })
      .catch(error => { if (!controller.signal.aborted) setStationsError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setStationsLoading(false); });
    return () => controller.abort();
  }, [stationRequest]);
  useEffect(() => auth ? onAuthStateChanged(auth, next => { setUser(next); setAuthReady(true); }) : undefined, []);
  useEffect(() => {
    let active = true;
    setFavorites([]);
    setFavoritesError('');
    setFavoritesLoading(Boolean(user));
    if (user) api('/favorites', { signal: AbortSignal.timeout(45000) })
      .then(data => {
        if (!Array.isArray(data?.favorites)) throw new Error('Invalid saved stations response.');
        if (active) setFavorites(data.favorites);
      })
      .catch(error => { if (active) setFavoritesError(error.message); })
      .finally(() => { if (active) setFavoritesLoading(false); });
    return () => { active = false; };
  }, [user, favoritesRequest]);
  async function act(action) {
    setBusy(true); setError('');
    try { await action(); } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  const station = stations.find(item => item.id === selected);
  const saved = favorites.some(item => item.station_id === selected);
  async function toggleFavorite() {
    const stationId = selected;
    const owner = user?.uid;
    if (!owner || !station || favoritesLoading || favoritesError) return;
    setBusy(true);
    setFavoritesError('');
    try {
      await api(saved ? `/favorites/${encodeURIComponent(stationId)}` : '/favorites', saved ? { method: 'DELETE', signal: AbortSignal.timeout(45000) } : { method: 'POST', body: JSON.stringify({ station_id: stationId }), signal: AbortSignal.timeout(45000) });
      if (auth.currentUser?.uid === owner) {
        setFavorites(previous => saved ? previous.filter(item => item.station_id !== stationId) : [...previous, { station_id: stationId }]);
      }
    } catch (error) {
      if (auth.currentUser?.uid === owner) setFavoritesError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const filtered = stations.filter(item => `${item.name} ${item.routes.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()));
  const status = {
    live: { label: 'Live mode', className: 'status-live' },
    demo: { label: 'Demo mode', className: 'status-demo' },
    unknown: { label: 'Backend mode unavailable', className: 'status-offline' },
    loading: { label: 'Checking backend…', className: 'status-pending' },
  }[transitMode];
  return <><header><div><p className="eyebrow">YOUR CITY, CONNECTED</p><h1>NYC Transit Hub<span className="dot">.</span></h1><p>Find your station. Plan your next move.</p></div>{auth && <button disabled={busy || !authReady} onClick={() => act(user ? logOut : logIn)}>{!authReady ? 'Checking sign-in…' : user ? 'Sign out' : 'Sign in with Google'}</button>}</header>
    <div className={`notice status-banner ${status.className}`} role="status"><span className="status-dot" aria-hidden="true" /><strong>{status.label}</strong></div>
    {error && <p className="error" role="alert">{error}</p>}
    <main><aside>
    <section className="panel"><h2>Saved stations</h2>
      {!auth ? <p>Add Firebase configuration to enable sign-in and favorites.</p> : !authReady ? <p role="status">Checking sign-in…</p> : !user ? <p>Sign in to save your stations.</p> : <>
        {station && <p>Selected station: <strong>{station.name}</strong></p>}
        <button type="button" disabled={busy || favoritesLoading || Boolean(favoritesError) || !station || stationsLoading || Boolean(stationsError)} onClick={toggleFavorite}>{busy ? 'Updating…' : saved ? 'Remove current station' : 'Save current station'}</button>
        {favoritesLoading && <p role="status">Loading saved stations…</p>}
        {favoritesError && <><p className="error" role="alert">Saved stations: {favoritesError}</p><button type="button" disabled={busy} onClick={() => setFavoritesRequest(current => current + 1)}>Retry saved stations</button></>}
        {favorites.map(item => <button type="button" className="favorite" key={item.station_id} aria-pressed={selected === item.station_id} onClick={() => setSelected(item.station_id)} disabled={!stations.some(station => station.id === item.station_id)}>{stations.find(station => station.id === item.station_id)?.name || item.station_id}</button>)}
        {!favoritesLoading && !favoritesError && !favorites.length && <p>No saved stations yet.</p>}
      </>}
    </section>
    {stationsLoading ? <section className="panel"><p role="status">Loading stations…</p></section> : stationsError ? <section className="panel"><p className="error" role="alert">Unable to load stations: {stationsError}</p><button type="button" onClick={() => setStationRequest(current => current + 1)}>Retry stations</button></section> : stations.length ? <StationSearch query={query} onChange={setQuery} stations={filtered} selected={selected} onSelect={setSelected} /> : <section className="panel"><p>No stations are available.</p><button type="button" onClick={() => setStationRequest(current => current + 1)}>Retry stations</button></section>}
</aside>
    {!stationsLoading && !stationsError && station && <StationPage key={station.id} station={station} />}</main><footer>NYC Transit Hub · Student project</footer></>;
}
