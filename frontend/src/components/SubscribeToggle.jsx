import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { targetDigest } from '../services/targets';
import { useI18n } from '../i18n';

// 🔔 alerts on/off for one station; new disruptions appear in the header bell.
export default function SubscribeToggle({ user, station }) {
  const { t } = useI18n();
  const [state, setState] = useState({ enabled: false, loading: true, error: '' });
  useEffect(() => {
    if (!user || !station) return undefined;
    let active = true;
    setState({ enabled: false, loading: true, error: '' });
    api('/subscriptions?limit=100').then(data => {
      const found = (data.subscriptions || []).find(item => item.target?.mode === 'subway' && item.target?.type === 'station' && item.target?.id === station.id);
      if (active) setState({ enabled: Boolean(found?.enabled), loading: false, error: '' });
    }).catch(error => { if (active) setState({ enabled: false, loading: false, error: error.message }); });
    return () => { active = false; };
  }, [station, user]);
  async function toggle() {
    const target = { mode: 'subway', type: 'station', id: station.id };
    const next = !state.enabled;
    setState(previous => ({ ...previous, loading: true, error: '' }));
    try {
      await api(`/subscriptions/${await targetDigest(target)}`, { method: 'PUT', body: JSON.stringify({ target, enabled: next }) });
      setState({ enabled: next, loading: false, error: '' });
    } catch (error) { setState(previous => ({ ...previous, loading: false, error: error.message })); }
  }
  if (!user || !station) return null;
  return <>
    <button type="button" className={`star-button large bell${state.enabled ? ' is-saved' : ''}`} aria-pressed={state.enabled} aria-label={state.enabled ? t('disableAlerts') : t('enableAlerts')} title={t('subscriptionHint')} aria-busy={state.loading} onClick={() => { if (!state.loading) toggle(); }}>
      <span aria-hidden="true">{state.enabled ? '🔔' : '🔕'}</span><span className="star-label">{state.enabled ? t('alertsOn') : t('alertsOff')}</span>
    </button>
    {state.error && <p className="error toggle-error" role="alert">{state.error}</p>}
  </>;
}
