import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import StationSearch from '../components/StationSearch';
import NearbyStations from '../components/NearbyStations';
import StationPage from './StationPage';
import ExplorePage from './ExplorePage';
import PlannerPage from './PlannerPage';
import SubscribeToggle from '../components/SubscribeToggle';
import NotificationBell from '../components/NotificationBell';
import { api } from '../services/api';
import { mergeComplexes, primaryId } from '../services/complexes';
import { auth, logIn, logOut } from '../services/firebase';
import { useI18n } from '../i18n';

// Express variants (FX = diamond F, 6X, 7X) share the local line's bullet in headers and lists.
const stationLines = routes => [...new Set((routes || []).map(route => /^[0-9A-Z]X$/.test(route) ? route[0] : route))];

export default function HomePage() {
  const { language, setLanguage, t } = useI18n();
  const [activePage, setActivePage] = useState('dashboard');
  const [stations, setStations] = useState([]);
  const [selected, setSelected] = useState('R20');
  const [query, setQuery] = useState('');
  const [transitMode, setTransitMode] = useState('loading');
  const [stationRequest, setStationRequest] = useState(0);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(Boolean(auth));
  const [user, setUser] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesError, setFavoritesError] = useState('');
  const [favoritesRequest, setFavoritesRequest] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort('timeout'), 15000);
    setTransitMode('loading');
    api('/health', { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setTransitMode(['live', 'demo'].includes(data?.transit_mode) ? data.transit_mode : 'unknown');
    }).catch(() => { if (!controller.signal.aborted) setTransitMode('unknown'); }).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [stationRequest]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort('timeout'), 15000);
    setStationsLoading(true); setStationsError('');
    api('/stations', { signal: controller.signal }).then(data => {
      if (!Array.isArray(data?.stations)) throw new Error('Invalid stations response.');
      // Platforms of one station complex (e.g. Fulton St 2/3, 4/5, A/C, J/Z) are merged into one station.
      const next = mergeComplexes(data.stations.filter(item => item?.id && item?.name).map(item => ({ ...item, routes: Array.isArray(item.routes) ? item.routes : [] })));
      setStations(next); setSelected(current => next.some(item => item.id === primaryId(current)) ? primaryId(current) : (next[0]?.id || ''));
    }).catch(error => { if (!controller.signal.aborted) setStationsError(error.message); }).finally(() => { clearTimeout(timer); if (!controller.signal.aborted) setStationsLoading(false); });
    return () => { clearTimeout(timer); controller.abort(); };
  }, [stationRequest]);
  useEffect(() => {
    if (!auth) { setAuthLoading(false); return undefined; }
    return onAuthStateChanged(auth, next => { setUser(next); setAuthLoading(false); }, error => { setAuthError(error.message); setAuthLoading(false); });
  }, []);
  useEffect(() => {
    let active = true;
    setFavorites([]); setFavoritesError(''); setFavoritesLoading(Boolean(user));
    if (user) api('/favorites', { signal: AbortSignal.timeout(45000) }).then(data => {
      if (!Array.isArray(data?.favorites)) throw new Error('Invalid saved stations response.');
      if (active) setFavorites(data.favorites);
    }).catch(error => { if (active) setFavoritesError(error.message); }).finally(() => { if (active) setFavoritesLoading(false); });
    return () => { active = false; };
  }, [user, favoritesRequest]);

  const station = stations.find(item => item.id === selected);
  const saved = favorites.some(item => primaryId(item.station_id) === selected);
  // Older saves may point at another platform of the same complex; show each complex once.
  const savedStations = favorites.filter((item, index) => favorites.findIndex(other => primaryId(other.station_id) === primaryId(item.station_id)) === index);
  async function toggleFavorite(stationId = selected) {
    if (!user || !stationId || favoritesLoading || favoritesError || busy) return;
    stationId = primaryId(stationId);
    const matching = favorites.filter(item => primaryId(item.station_id) === stationId).map(item => item.station_id);
    const isSaved = matching.length > 0;
    const owner = user.uid;
    setBusy(true); setFavoritesError('');
    try {
      if (isSaved) for (const id of matching) await api(`/favorites/${encodeURIComponent(id)}`, { method: 'DELETE', signal: AbortSignal.timeout(45000) });
      else await api('/favorites', { method: 'POST', body: JSON.stringify({ station_id: stationId }), signal: AbortSignal.timeout(45000) });
      if (auth.currentUser?.uid === owner) setFavorites(previous => isSaved ? previous.filter(item => !matching.includes(item.station_id)) : [...previous, { station_id: stationId }]);
    } catch (error) { if (auth.currentUser?.uid === owner) setFavoritesError(error.message); } finally { setBusy(false); }
  }
  // Explore and the dashboard share one station view; line bullets open that line on Explore.
  const [exploreTarget, setExploreTarget] = useState(null);
  function openLine(routeId, stationId) {
    const station = stationId ? stations.find(item => item.id === primaryId(stationId)) : null;
    setExploreTarget({ mode: 'subway', routeId, stationId: stationId ? primaryId(stationId) : null, station, at: Date.now() });
    setActivePage('explore');
  }
  function openOnDashboard(stationId) {
    setSelected(primaryId(stationId)); setQuery(''); setActivePage('dashboard');
  }
  function renderStationPanel(value, { inExplore = false, onClose } = {}) {
    const isSaved = favorites.some(item => primaryId(item.station_id) === value.id);
    const lines = stationLines(value.routes);
    return <>
      <section className="panel station-header">
        <div><p className="eyebrow">{t('subwayStation')}</p><h2 id={inExplore ? undefined : 'station-title'} className="station-title" tabIndex={-1}>{value.name}</h2>
          <div className="bullets" aria-label={`Lines ${lines.join(', ')}`}>{lines.map(route => <button type="button" key={route} className="route-link" title={t('openLineInExplore')} aria-label={`${t('openLineInExplore')}: ${route}`} onClick={() => openLine(route, value.id)}><span className="route" data-route={route} aria-hidden="true">{route}</span></button>)}</div>
          {inExplore && <button type="button" className="link-button open-dashboard" onClick={() => openOnDashboard(value.id)}>{t('openOnDashboard')} →</button>}
        </div>
        <div className="header-buttons">{auth && <button type="button" className={`star-button large${isSaved ? ' is-saved' : ''}`} aria-pressed={isSaved} aria-label={isSaved ? t('removeSavedStation') : t('saveStation')} title={!user ? t('signInToSaveStations') : undefined} aria-busy={busy} disabled={authLoading || (Boolean(user) && (favoritesLoading || Boolean(favoritesError)))} onClick={() => (user ? toggleFavorite(value.id) : changeAuth())}><span aria-hidden="true">{isSaved ? '★' : '☆'}</span><span className="star-label">{busy ? t('updating') : isSaved ? t('saved') : t('save')}</span></button>}{user && <SubscribeToggle user={user} station={value} />}{onClose && <button type="button" className="icon-button" aria-label={t('close')} onClick={onClose}><span aria-hidden="true">✕</span></button>}</div>
      </section>
      <StationPage key={value.id} station={value} />
    </>;
  }
  function pickStation(stationId) {
    setSelected(primaryId(stationId)); setQuery('');
    // The clicked result disappears with the cleared search, so move focus to the station heading.
    setTimeout(() => globalThis.document?.getElementById('station-title')?.focus(), 0);
  }
  async function changeAuth() {
    setAuthError('');
    // Sign-in does not lock the button: after the Google popup is closed, Firebase can take several seconds
    // (or, with some browser popup policies, never) to report the cancel. Clicking again replaces the popup.
    if (!user) {
      try { await logIn(); }
      catch (error) { setAuthError(error.message); }
      return;
    }
    setBusy(true);
    try { await logOut(); }
    catch (error) { setAuthError(error.message); }
    finally { setBusy(false); }
  }
  const status = { live: [t('liveMode'), 'status-live'], demo: [t('demoMode'), 'status-demo'], unknown: [t('modeUnavailable'), 'status-offline'], loading: [t('checkingBackend'), 'status-pending'] }[transitMode];
  const pages = [['dashboard', t('dashboard')], ['explore', t('explore')], ['planner', t('planner')]];

  const authLabel = authLoading ? t('checkingSignIn') : user ? t('signOut') : t('signIn');
  return <div className="app-shell"><a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <h1 className="brand">{t('appName')}<span className="dot">.</span></h1>
      <nav className="main-nav" aria-label="Main navigation">{pages.map(([id, label]) => <button type="button" key={id} aria-current={activePage === id ? 'page' : undefined} onClick={() => { if (id === 'explore') setExploreTarget(null); setActivePage(id); }}>{label}</button>)}</nav>
      <div className="header-actions">
        <label className="icon-select" title={t('language')}><span aria-hidden="true">🌐</span><span className="visually-hidden">{t('language')}</span><select id="language" value={language} onChange={event => setLanguage(event.target.value)}><option value="en">EN</option><option value="zh">中文</option></select></label>
        {user && <NotificationBell user={user} />}
        {auth && <button type="button" className={`icon-button${user ? '' : ' text'}`} aria-label={authLabel} title={authLabel} disabled={busy || authLoading} onClick={changeAuth}>{user ? <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg> : <span aria-hidden="true">{authLoading ? '…' : t('signInShort')}</span>}</button>}
      </div>
    </header>
    {/* Live mode is the normal state, so only demo/offline backends get a banner. */}
    {transitMode !== 'live' && transitMode !== 'loading' && <div className={`notice status-banner ${status[1]}`} role="status"><span className="status-dot" aria-hidden="true" /><strong>{status[0]}</strong></div>}
    {authError && <p className="error global-message" role="alert">{authError}</p>}
    <main id="main-content" className="page-main">
      {activePage === 'dashboard' && <div className="dash">
        <aside className="dash-side">
          <StationSearch query={query} onChange={setQuery} stations={stations} selected={selected} onSelect={pickStation} loading={stationsLoading} error={stationsError} onRetry={() => setStationRequest(value => value + 1)} />
          <NearbyStations stations={stations} selected={selected} onSelect={pickStation} />
          <section className="panel list-panel" aria-labelledby="saved-stations-heading"><h2 id="saved-stations-heading">{t('savedStations')}</h2>
            {!auth ? <p className="muted">{t('accountsUnavailable')}</p> : authLoading ? <p role="status">{t('loading')}</p> : !user ? <p className="muted">{t('signInToSaveStations')}</p> : <>
              {favoritesLoading && <p role="status">{t('loading')}</p>}
              {favoritesError && <div className="state-message"><p className="error" role="alert">{favoritesError}</p><button type="button" onClick={() => setFavoritesRequest(value => value + 1)}>{t('retrySavedStations')}</button></div>}
              {savedStations.length > 0 && <ul className="row-list">{savedStations.map(item => {
                const saved = stations.find(value => value.id === primaryId(item.station_id));
                const name = saved?.name || item.station_id;
                return <li key={item.station_id} className="row-item">
                  <button type="button" className="row-main" aria-pressed={selected === saved?.id} disabled={!saved} onClick={() => pickStation(saved.id)}><span className="row-text"><strong>{name}</strong></span><span className="bullets" aria-hidden="true">{stationLines(saved?.routes).map(route => <span key={route} className="route small" data-route={route}>{route}</span>)}</span></button>
                  <button type="button" className="star-button is-saved" aria-pressed="true" aria-label={`${t('removeSaved')}: ${name}`} disabled={busy || favoritesLoading} onClick={() => toggleFavorite(item.station_id)}><span aria-hidden="true">★</span></button>
                </li>;
              })}</ul>}
              {!favoritesLoading && !favoritesError && !favorites.length && <p className="muted">{t('noSavedStations')}</p>}
            </>}
          </section>
        </aside>
        <div className="dash-main">
          {stationsLoading ? <section className="panel"><p role="status">{t('loading')}</p></section> : stationsError ? null : station ? <>
            {renderStationPanel(station)}
          </> : <p>No stations are available.</p>}
        </div>
      </div>}
      {activePage === 'explore' && <ExplorePage user={user} openTarget={exploreTarget} onOpenLine={openLine} onOpenStation={openOnDashboard} />}{activePage === 'planner' && <PlannerPage />}
    </main></div>;
}
