// A Target is { mode: 'subway' | 'bus', type: 'station' | 'stop' | 'route', id }.
export const targetKey = target => `${target.mode}:${target.type}:${target.id}`;

// Favorite and subscription IDs are the SHA-256 hex of the compact JSON array [mode, type, id].
export async function targetDigest(target) {
  const bytes = new TextEncoder().encode(JSON.stringify([target.mode, target.type, target.id]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}

export function detailPath(target) {
  const id = encodeURIComponent(target.id);
  if (target.type === 'station') return `/stations/${id}`;
  if (target.type === 'stop') return `/bus/stops/${id}`;
  return `/${target.mode}/routes/${id}`;
}

export function detailLabel(target, data) {
  if (target.type === 'station') return data?.station?.name;
  if (target.type === 'stop') return data?.stop?.name;
  const route = data?.route;
  if (!route) return undefined;
  return route.short_name && route.name && route.short_name !== route.name ? `${route.short_name} · ${route.name}` : route.short_name || route.name;
}
