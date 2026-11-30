import React from 'react';
import { useTargetLabel } from '../hooks/useTargetLabel';
import { targetKey } from '../services/targets';
import { useI18n } from '../i18n';

const kindKey = target => target.type === 'stop' ? 'busStop' : target.mode === 'bus' ? 'busRoute' : target.type === 'route' ? 'subwayRoute' : 'subwayStation';

function SavedRow({ item, onOpen, onRemove, busy, disabled }) {
  const { t } = useI18n();
  const label = useTargetLabel(item.target);
  return <li className="saved-row">
    <button type="button" className="saved-open" onClick={() => onOpen(item.target, label.data)} disabled={label.missing}>
      <span className={`kind-tag kind-${item.target.mode}`}>{t(kindKey(item.target))}</span>
      <strong>{label.name}</strong>
      {label.missing && <small>{t('noLongerListed')}</small>}
    </button>
    <button type="button" className="icon-button" aria-label={`${t('removeSaved')}: ${label.name}`} disabled={busy || disabled} onClick={() => onRemove(item.target)}><span aria-hidden="true">✕</span></button>
  </li>;
}

// Bus stops and routes (and subway routes) saved through /api/v2/favorites.
// Subway stations stay on the dashboard's "Saved stations" panel.
export default function SavedItemsPanel({ user, saved, onOpen }) {
  const { t } = useI18n();
  const rows = saved.items.filter(item => !(item.target.mode === 'subway' && item.target.type === 'station'));
  return <section className="saved-panel" aria-labelledby="saved-items-heading">
    <h3 id="saved-items-heading">{t('savedRoutesStops')}</h3>
    {!user ? <p className="muted">{t('signInToSave')}</p>
      : saved.loading ? <p role="status">{t('loading')}</p>
      : saved.error ? <div className="state-message"><p className="error" role="alert">{saved.error}</p><button type="button" onClick={saved.reload}>{t('retry')}</button></div>
      : <>
        {saved.actionError && <p className="error" role="alert">{saved.actionError}</p>}
        {rows.length ? <ul className="saved-list">{rows.map(item => <SavedRow key={item.id} item={item} onOpen={onOpen} onRemove={saved.toggle} busy={saved.pendingKey === targetKey(item.target)} disabled={Boolean(saved.pendingKey)} />)}</ul>
          : <p className="muted">{t('noSavedRoutesStops')}</p>}
      </>}
  </section>;
}
