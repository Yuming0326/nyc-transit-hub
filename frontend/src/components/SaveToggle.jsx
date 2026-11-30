import React from 'react';
import { useI18n } from '../i18n';

// Star + text so saved state is not shown by color alone.
export default function SaveToggle({ saved, busy, disabled, onToggle, label }) {
  const { t } = useI18n();
  return <button type="button" className={`save-toggle${saved ? ' is-saved' : ''}`} aria-pressed={saved} aria-label={`${saved ? t('removeSaved') : t('save')}: ${label}`} disabled={disabled || busy} onClick={onToggle}>
    <span aria-hidden="true">{saved ? '★' : '☆'}</span> {busy ? t('updating') : saved ? t('saved') : t('save')}
  </button>;
}
