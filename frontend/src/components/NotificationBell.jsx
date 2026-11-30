import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useI18n } from '../i18n';

const POLL_MS = 60000;

// Header bell with an unread badge; opens a small list of private notices.
export default function NotificationBell({ user }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ data: null, loading: false, error: '' });
  const busy = useRef(false);
  const wrapper = useRef(null);
  const refresh = useCallback(async () => {
    if (!user || busy.current) return;
    busy.current = true;
    setState(previous => ({ ...previous, loading: true, error: '' }));
    try {
      await api('/notifications/evaluate', { method: 'POST', body: '{}' });
      const data = await api('/notifications?limit=20');
      setState({ data, loading: false, error: '' });
    } catch (error) { setState(previous => ({ ...previous, loading: false, error: error.message })); }
    finally { busy.current = false; }
  }, [user]);
  useEffect(() => {
    if (!user) { setState({ data: null, loading: false, error: '' }); return undefined; }
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh, user]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = event => { if (event.key === 'Escape') setOpen(false); };
    const onClick = event => { if (wrapper.current && !wrapper.current.contains(event.target)) setOpen(false); };
    document.addEventListener('keydown', onKey); document.addEventListener('mousedown', onClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, [open]);
  async function setRead(item, read) {
    try {
      await api(`/notifications/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ read }) });
      setState(previous => ({ ...previous, data: { ...previous.data, notifications: previous.data.notifications.map(row => row.id === item.id ? { ...row, read } : row), unread_count: Math.max(0, (previous.data.unread_count || 0) + (read ? -1 : 1)) } }));
    } catch (error) { setState(previous => ({ ...previous, error: error.message })); }
  }
  if (!user) return null;
  const rows = state.data?.notifications || [];
  const unread = state.data?.unread_count || 0;
  return <div className="bell-wrapper" ref={wrapper}>
    <button type="button" className="icon-button bell-button" aria-expanded={open} aria-haspopup="true" aria-label={`${t('notifications')}${unread ? `, ${unread} ${t('unreadLabel')}` : ''}`} onClick={() => setOpen(value => !value)}>
      <span aria-hidden="true">🔔</span>{unread > 0 && <span className="bell-badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="bell-menu" role="dialog" aria-label={t('notifications')}>
      <div className="panel-heading"><h2>{t('notifications')}</h2><button type="button" className="link-button" onClick={refresh} disabled={state.loading}>{t('refresh')}</button></div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.loading && !state.data && <p role="status">{t('loading')}</p>}
      {state.data && !rows.length && <p className="muted">{t('noNotificationsHint')}</p>}
      {rows.length > 0 && <ul className="row-list">{rows.map(item => <li className={`row-item info-row notification-row${item.read ? '' : ' unread'}`} key={item.id}><span className={`state-dot state-${item.read ? 'unknown' : 'new'}`} aria-label={item.read ? undefined : t('unreadLabel')} /><div className="row-text grow"><strong>{item.title}</strong><span className="notification-body">{item.body}</span><small>{new Date(item.created_at).toLocaleString()}</small></div><button type="button" className="link-button" onClick={() => setRead(item, !item.read)}>{item.read ? t('markUnread') : t('markRead')}</button></li>)}</ul>}
    </div>}
  </div>;
}
