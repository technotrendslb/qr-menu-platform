export const tenantBase = typeof window === 'undefined' ? '' : (window.location.pathname.match(/^\/r\/[a-z0-9-]+/)?.[0] || '');
export const tokenKey = 'restaurant-token:' + (tenantBase || 'standalone');
export async function api(path, { method = 'GET', body, form } = {}) {
  const h = {}; const t = localStorage.getItem(tokenKey);
  if (t) h.Authorization = 'Bearer ' + t;
  if (body) h['Content-Type'] = 'application/json';
  const r = await fetch(tenantBase + '/api' + path, { method, headers: h, body: form || (body && JSON.stringify(body)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}
export const img = (p) => (p ? tenantBase + '/uploads/' + p : '');
