import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import { auth } from '../services/firebase';
import { targetKey } from '../services/targets';

const MAX_PAGES = 5;

async function loadAll() {
  const items = [];
  let cursor = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await api(`/v2/favorites?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal: AbortSignal.timeout(45000) });
    if (!Array.isArray(data?.favorites)) throw new Error('Invalid saved items response.');
    items.push(...data.favorites.filter(item => item?.id && item?.target));
    cursor = data.next_cursor;
    if (!cursor) break;
  }
  return items;
}

// Typed saved items (subway stations, bus stops, subway and bus routes) from /api/v2/favorites.
export function useSavedItems(user) {
  const owner = user?.uid || null;
  const [state, setState] = useState({ items: [], loading: Boolean(owner), error: '' });
  const [pendingKey, setPendingKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let active = true;
    setActionError('');
    if (!owner) { setState({ items: [], loading: false, error: '' }); return undefined; }
    setState({ items: [], loading: true, error: '' });
    loadAll()
      .then(items => { if (active) setState({ items, loading: false, error: '' }); })
      .catch(error => { if (active) setState({ items: [], loading: false, error: error.message }); });
    return () => { active = false; };
  }, [owner, request]);

  const find = useCallback(target => state.items.find(item => targetKey(item.target) === targetKey(target)), [state.items]);

  async function toggle(target) {
    if (!owner || pendingKey || state.loading || state.error) return;
    const key = targetKey(target);
    const existing = find(target);
    setPendingKey(key); setActionError('');
    try {
      if (existing) {
        await api(`/v2/favorites/${encodeURIComponent(existing.id)}`, { method: 'DELETE', signal: AbortSignal.timeout(45000) });
        if (auth?.currentUser?.uid === owner) setState(previous => ({ ...previous, items: previous.items.filter(item => item.id !== existing.id) }));
      } else {
        const created = await api('/v2/favorites', { method: 'POST', body: JSON.stringify({ target }), signal: AbortSignal.timeout(45000) });
        const item = created?.id && created?.target ? created : { id: key, target };
        if (auth?.currentUser?.uid === owner) setState(previous => ({ ...previous, items: [...previous.items.filter(row => targetKey(row.target) !== key), item] }));
      }
    } catch (error) {
      if (auth?.currentUser?.uid === owner) setActionError(error.message);
    } finally {
      setPendingKey('');
    }
  }

  return {
    ...state,
    pendingKey,
    actionError,
    isSaved: target => Boolean(find(target)),
    toggle,
    reload: () => setRequest(value => value + 1),
  };
}
