import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import ResourceState from '../components/ResourceState';
import { useI18n } from '../i18n';
import { stationLines } from '../components/StationSearch';
import { targetDigest as targetId } from '../services/targets';

export default function NotificationsPage({ user, station }) {
  const { t } = useI18n();
  const [state, setState] = useState({ data: null, loading: Boolean(user), error: '' });
  const [subscription, setSubscription] = useState({ enabled: false, loading: false, error: '' });
  const evaluating = useRef(false);
  const load = useCallback(async () => {
    if (!user) return;
    setState(previous => ({ ...previous, loading: true, error: '' }));
    try {
      const data = await api('/notifications?limit=50');
      setState({ data, loading: false, error: '' });
    } catch (error) { setState(previous => ({ ...previous, loading: false, error: error.message })); }
  }, [user]);
  const evaluate = useCallback(async () => {
    if (!user || evaluating.current) return;
    evaluating.current = true;
    try { await api('/notifications/evaluate', { method: 'POST', body: '{}' }); await load(); }
    catch (error) { setState(previous => ({ ...previous, loading: false, error: error.message })); }
    finally { evaluating.current = false; }
  }, [load, user]);
  useEffect(() => {
    if (!user) { setState({ data: null, loading: false, error: '' }); return undefined; }
    evaluate();
    const timer = setInterval(evaluate, 30000);
    return () => clearInterval(timer);
  }, [evaluate, user]);
  useEffect(() => {
    if (!user || !station) return undefined;
    let active = true;
    api('/subscriptions?limit=100').then(data => {
      const found = (data.subscriptions || []).find(item => item.target?.mode === 'subway' && item.target?.type === 'station' && item.target?.id === station.id);
      if (active) setSubscription({ enabled: Boolean(found?.enabled), loading: false, error: '' });
    }).catch(error => { if (active) setSubscription({ enabled: false, loading: false, error: error.message }); });
    return () => { active = false; };
  }, [station, user]);
  async function toggleSubscription() {
    const target = { mode: 'subway', type: 'station', id: station.id };
    setSubscription(previous => ({ ...previous, loading: true, error: '' }));
    try {
      const id = await targetId(target);
      const next = !subscription.enabled;
      await api(`/subscriptions/${id}`, { method: 'PUT', body: JSON.stringify({ target, enabled: next }) });
      setSubscription({ enabled: next, loading: false, error: '' });
    } catch (error) { setSubscription(previous => ({ ...previous, loading: false, error: error.message })); }
  }
  async function setRead(notification, read) {
    try {
      await api(`/notifications/${encodeURIComponent(notification.id)}`, { method: 'PATCH', body: JSON.stringify({ read }) });
      setState(previous => ({ ...previous, data: { ...previous.data, notifications: previous.data.notifications.map(item => item.id === notification.id ? { ...item, read } : item), unread_count: previous.data.unread_count + (read ? -1 : 1) } }));
    } catch (error) { setState(previous => ({ ...previous, error: error.message })); }
  }
  if (!user) return <div className="dash"><div className="dash-main"><section className="panel"><h2>{t('notifications')}</h2><p className="muted">{t('signInNotifications')}</p></section></div></div>;
  const rows = state.data?.notifications || [];
  const unread = state.data?.unread_count || 0;
  return <div className="dash"><div className="dash-side">
    <section className="panel station-header compact-header"><div><p className="eyebrow">{t('subscriptions')}</p>{station ? <><h2 className="station-title">{station.name}</h2><div className="bullets" aria-hidden="true">{stationLines(station.routes).map(route => <span key={route} className="route" data-route={route}>{route}</span>)}</div></> : <p>{t('pickStationToSubscribe')}</p>}</div>
      {station && <button type="button" className={`star-button large bell${subscription.enabled ? ' is-saved' : ''}`} aria-pressed={subscription.enabled} aria-label={subscription.enabled ? t('disableAlerts') : t('enableAlerts')} onClick={toggleSubscription} disabled={subscription.loading}><span aria-hidden="true">{subscription.enabled ? '🔔' : '🔕'}</span><span className="star-label">{subscription.loading ? t('updating') : subscription.enabled ? t('alertsOn') : t('alertsOff')}</span></button>}
    </section>
    {subscription.error && <p role="alert" className="error">{subscription.error}</p>}
    <section className="panel list-panel"><p className="muted">{t('subscriptionNote')}</p></section>
  </div><div className="dash-main">
    <section className="panel"><div className="panel-heading"><h2>{t('notifications')} <span className="count-badge" aria-label={`${unread} unread`}>{unread}</span></h2><button type="button" className="refresh-button" onClick={evaluate} disabled={state.loading}>{t('refresh')}</button></div>
      <ResourceState {...state} onRetry={evaluate} empty={Boolean(state.data) && !rows.length} emptyMessage={t('noNotifications')}>
        <ul className="row-list">{rows.map(item => <li className={`row-item info-row notification-row${item.read ? '' : ' unread'}`} key={item.id}><span className={`state-dot state-${item.read ? 'unknown' : 'new'}`} aria-label={item.read ? undefined : t('unreadLabel')} /><div className="row-text grow"><strong>{item.title}</strong><span className="notification-body">{item.body}</span><small>{new Date(item.created_at).toLocaleString()}</small></div><button type="button" className="link-button" onClick={() => setRead(item, !item.read)}>{item.read ? t('markUnread') : t('markRead')}</button></li>)}</ul>
      </ResourceState>
    </section>
  </div></div>;
}
