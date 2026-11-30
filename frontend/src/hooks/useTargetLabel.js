import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { detailLabel, detailPath, targetKey } from '../services/targets';

// Shared across components so each station/stop/route name is fetched once per page load.
const cache = new Map();

function lookup(target) {
  const key = targetKey(target);
  if (!cache.has(key)) {
    const promise = api(detailPath(target), { signal: AbortSignal.timeout(20000) })
      .then(data => ({ name: detailLabel(target, data) || target.id, data, missing: false }))
      .catch(error => {
        cache.delete(key); // allow a later retry
        return { name: target.id, data: null, missing: /not found/i.test(error.message), error: error.message };
      });
    cache.set(key, promise);
  }
  return cache.get(key);
}

export function rememberTargetName(target, name) {
  if (target?.id && name) cache.set(targetKey(target), Promise.resolve({ name, data: null, missing: false }));
}

export function useTargetLabel(target) {
  const key = target ? targetKey(target) : '';
  const [result, setResult] = useState({ name: target?.id || '', loading: Boolean(target), missing: false, data: null });
  useEffect(() => {
    if (!target) return undefined;
    let active = true;
    setResult(previous => ({ ...previous, name: target.id, loading: true }));
    lookup(target).then(value => { if (active) setResult({ ...value, loading: false }); });
    return () => { active = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return result;
}
