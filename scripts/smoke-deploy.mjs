// Deployment smoke test: health, status, CSRF, registration, login, session, referral preview, logout.
// Fictional data only. Submits NO reports and triggers NO notifications.
const BASE = (process.env.BASE ?? 'http://localhost:4000').replace(/\/$/, '');
const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', '|', name, info ? '| ' + info : ''); };

async function call(method, path, body, extra = {}) {
  const headers = { 'content-type': 'application/json', cookie: cookieHeader(), ...extra };
  if (method !== 'GET' && jar.get('sh_csrf')) headers['x-csrf-token'] = jar.get('sh_csrf');
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [kv] = c.split(';'); const i = kv.indexOf('=');
    const k = kv.slice(0, i), v = kv.slice(i + 1);
    if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) || v === '') jar.delete(k); else jar.set(k, v);
  }
  let json = null; try { json = await res.json(); } catch { /* not json */ }
  return { status: res.status, json, headers: res.headers };
}

const h = await call('GET', '/api/health');
check('health', h.status === 200 && h.json?.data?.status === 'ok', String(h.status));
const st = await call('GET', '/api/system/status');
check('system status: demo mode, audio flag present', st.status === 200 && st.json?.data?.mode === 'demo' && typeof st.json?.data?.audioAvailable === 'boolean', JSON.stringify({ mode: st.json?.data?.mode, audioAvailable: st.json?.data?.audioAvailable }));
const noCsrf = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
check('state-changing request without CSRF token is refused', noCsrf.status === 403, String(noCsrf.status));
await call('GET', '/api/auth/csrf');
check('CSRF cookie issued', jar.has('sh_csrf'));
const email = `deploy-smoke-${Date.now()}@example.com`;
const reg = await call('POST', '/api/auth/register', { email, password: 'abc123', displayName: 'Smoke Test (fictional)', acceptTerms: true, preferredLanguage: 'en' });
check('registration (fictional account)', reg.status === 201 && jar.has('sh_session'), String(reg.status));
const me = await call('GET', '/api/auth/me');
check('session works after registration', me.status === 200 && me.json?.data?.user?.email === email, String(me.status));
await call('POST', '/api/auth/logout');
check('logout clears session', !jar.has('sh_session'));
await call('GET', '/api/auth/csrf');
const bad = await call('POST', '/api/auth/login', { email, password: 'wrong123' });
check('wrong password refused', bad.status === 401, String(bad.status));
const login = await call('POST', '/api/auth/login', { email, password: 'abc123' });
check('login', login.status === 200 && jar.has('sh_session'), String(login.status));
const orgs = await call('GET', '/api/organizations');
const list = orgs.json?.data?.items ?? orgs.json?.data;
check('directory lists organisations (all demo)', orgs.status === 200 && Array.isArray(list) && list.length > 0 && list.every((o) => o.isDemo), `${Array.isArray(list) ? list.length : '?'} orgs`);
if (Array.isArray(list) && list[0]) {
  const prev = await call('POST', '/api/referrals/preview', { organizationId: list[0].id, shareDisplayName: false, sharePhone: false, preferredContact: 'PLATFORM' });
  check('referral consent preview (nothing sent)', prev.status === 200 && Array.isArray(prev.json?.data?.neverShared), String(prev.status));
}
const safety = await call('GET', '/api/settings');
check('survivor settings readable', safety.status === 200, String(safety.status));
await call('POST', '/api/auth/logout');
console.log(results.every(Boolean) ? `ALL ${results.length} CHECKS PASSED` : 'SOME CHECKS FAILED');
