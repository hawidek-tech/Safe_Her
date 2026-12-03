// Run: cd e2e && npm install && npm test   (backend on :4000 and frontend on :5173 must be running, demo seed loaded)
// End-to-end scenarios A–G through the real UI (headless Chrome). Fictional data only.
import puppeteer from 'puppeteer-core';
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
import fs from 'node:fs';
const OUT = new URL('./screenshots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const consoleErrors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ADDIS = { latitude: 9.012, longitude: 38.762, accuracy: 20 };
const uniq = Date.now();

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run'] });

async function newPage(width = 1280, height = 900) {
  const ctx = await browser.createBrowserContext();
  await ctx.overridePermissions(BASE, ['geolocation']);
  const page = await ctx.newPage();
  await page.setViewport({ width, height });
  await page.setGeolocation(ADDIS);
  page.on('console', (m) => m.type() === 'error' && !/401|Failed to load resource/.test(m.text()) && consoleErrors.push(`${page.url()} ${m.text()}`));
  page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${page.url()} ${e.message}`));
  return page;
}
const go = async (p, path) => { await p.goto(BASE + path, { waitUntil: 'networkidle0' }); await sleep(250); };
const shot = (p, n, full = true) => p.screenshot({ path: `${OUT}${n}.png`, fullPage: full });
const text = (p) => p.evaluate(() => document.body.innerText);
const api = (p, path, opts = {}) =>
  p.evaluate(async (path, opts) => {
    const csrf = document.cookie.split('; ').find((c) => c.startsWith('sh_csrf='))?.split('=')[1];
    const r = await fetch('/api' + path, { credentials: 'include', headers: { 'content-type': 'application/json', ...(csrf ? { 'x-csrf-token': csrf } : {}) }, ...opts });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, path, opts);

async function click(p, label, sel = 'button, a, label, [role=tab]') {
  const ok = await p.evaluate((label, sel) => {
    const els = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null || e.tagName === 'LABEL');
    const el = els.find((b) => b.textContent.trim() === label && !b.disabled) || els.find((b) => b.textContent.trim().includes(label) && !b.disabled);
    if (el) el.click();
    return !!el;
  }, label, sel);
  if (!ok) throw new Error(`click target not found: "${label}"`);
  await sleep(350);
}
async function fill(p, labelText, value) {
  const id = await p.evaluate((labelText) => {
    const l = [...document.querySelectorAll('label')].find((x) => x.textContent.trim().startsWith(labelText));
    return l?.htmlFor || null;
  }, labelText);
  if (!id) throw new Error(`field not found: ${labelText}`);
  await p.click(`[id="${id}"]`, { clickCount: 3 });
  await p.type(`[id="${id}"]`, value);
}
async function login(p, email, pw) {
  await go(p, '/login');
  await p.type('input[type=email]', email);
  await p.type('input[autocomplete=current-password]', pw);
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), p.click('button[type=submit]')]);
  await sleep(300);
}
async function scenario(name, fn) {
  try {
    const notes = await fn();
    results.push({ name, ok: true, notes: notes ?? '' });
    console.log(`PASS | ${name} | ${notes ?? ''}`);
  } catch (e) {
    results.push({ name, ok: false, notes: e.message });
    console.log(`FAIL | ${name} | ${e.message}`);
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

// ---------------------------------------------------------------- A
await scenario('A Survivor reporting', async () => {
  const p = await newPage();
  await go(p, '/register');
  await fill(p, 'What should we call you?', 'Scenario A');
  await fill(p, 'Email', `a${uniq}@example.com`);
  await fill(p, 'Password', 'ScenarioPass2026');
  await click(p, 'I have read how SafeHer handles my data', 'label');
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), click(p, 'Create account')]);
  assert(p.url().endsWith('/dashboard'), 'not redirected to dashboard after register');
  await go(p, '/dashboard/reports/new');
  await click(p, 'Harassment', 'label');
  await p.type('textarea', 'Scenario A fictional description');
  await click(p, 'Continue');
  await click(p, 'Continue');
  await click(p, 'I understand and want to submit this report', 'label');
  await click(p, 'Submit report');
  await sleep(700);
  const body = await text(p);
  const ref = body.match(/SH-[A-Z2-9]{4}-[A-Z2-9]{4}/)?.[0];
  assert(ref, 'no reference code shown');
  await go(p, '/dashboard/reports');
  assert((await text(p)).includes(ref), 'report not in My reports');
  const mine = await api(p, '/reports');
  const id = mine.body.data[0].id;
  await click(p, 'Sign out');
  const q = await newPage();
  await login(q, 'demo2@safeher.demo', 'SafeHerDemo2026');
  const other = await api(q, `/reports/${id}`);
  assert(other.status === 404, `other survivor got ${other.status}`);
  return `ref ${ref}; other survivor → 404`;
});

// ---------------------------------------------------------------- B
await scenario('B Anonymous public reporting', async () => {
  const p = await newPage();
  await go(p, '/report');
  await click(p, 'Domestic violence', 'label');
  await click(p, 'I understand and want to submit this report', 'label');
  await click(p, 'Submit report');
  await sleep(700);
  await shot(p, 'b-anon-success', false);
  const vals = await p.$$eval('.font-mono', (els) => els.map((e) => e.textContent.trim()));
  const [ref, key] = vals;
  assert(/^SH-/.test(ref) && key?.length >= 10, 'no code/key shown');
  await go(p, '/report/track');
  await fill(p, 'Reference code', ref);
  await fill(p, 'Access key or PIN', key);
  await click(p, 'Check status');
  await sleep(500);
  assert((await text(p)).includes('Received'), 'status not shown');
  const wrong = await newPage();
  await go(wrong, '/report/track');
  await fill(wrong, 'Reference code', ref);
  await fill(wrong, 'Access key or PIN', 'not-the-key');
  await click(wrong, 'Check status');
  await sleep(500);
  assert(!(await text(wrong)).includes('Received'), 'wrong key revealed status');
  const pub = await api(wrong, '/reports');
  assert(pub.status === 401, 'reports list not protected');
  return `ref ${ref}; wrong key rejected; no public listing`;
});

// ---------------------------------------------------------------- C
let referralId = null;
await scenario('C Consent-based referral', async () => {
  const s = await newPage();
  await login(s, 'demo@safeher.demo', 'SafeHerDemo2026');
  await go(s, '/dashboard/services');
  await s.type('input[type=search]', 'Tesfa');
  await sleep(900);
  await click(s, 'Details');
  await click(s, 'Request a referral');
  await s.type('textarea', 'Scenario C: I would like legal advice (fictional).');
  await click(s, 'Share my display name', 'label');
  await click(s, 'Review what will be shared');
  await sleep(600);
  await shot(s, 'c-referral-review', false);
  const review = await text(s);
  assert(/never shared/i.test(review) && review.includes('Liya') && !review.includes('+251'), 'review screen missing data or shows unconsented phone');
  await click(s, 'I agree to share', 'label');
  await click(s, 'Send referral');
  await sleep(600);
  const list = await api(s, '/referrals');
  referralId = list.body.data.find((r) => r.shared.message?.startsWith('Scenario C')).id;
  const o = await newPage();
  await login(o, 'org@safeher.demo', 'SafeHerOrg2026');
  const det = await api(o, `/org/referrals/${referralId}`);
  assert(det.body.data.shared.displayName === 'Liya', 'org did not see consented name');
  assert(det.body.data.shared.phone === null, 'org saw phone that was not shared');
  await api(o, `/org/referrals/${referralId}`, { method: 'PATCH', body: JSON.stringify({ status: 'ACCEPTED', note: 'We will help (demo)' }) });
  await api(o, `/org/referrals/${referralId}`, { method: 'PATCH', body: JSON.stringify({ status: 'IN_PROGRESS' }) });
  await go(o, '/organization/referrals');
  await shot(o, 'c-org-inbox');
  await go(s, '/dashboard/referrals');
  assert((await text(s)).includes('We will help (demo)'), 'survivor does not see org note');
  await api(s, `/referrals/${referralId}/withdraw`, { method: 'POST' });
  const after = await api(o, `/org/referrals/${referralId}`);
  assert(!after.body.data.shared, 'org still sees shared details after withdrawal');
  const clinic = await newPage();
  await login(clinic, 'clinic@safeher.demo', 'SafeHerOrg2026');
  assert((await api(clinic, `/org/referrals/${referralId}`)).status === 404, 'other org could access referral');
  return 'consent preview → create → org accept/in-progress → survivor sees → withdraw revokes; other org 404';
});

// ---------------------------------------------------------------- D
await scenario('D Emergency SOS with location consent', async () => {
  const s = await newPage();
  await login(s, 'demo@safeher.demo', 'SafeHerDemo2026');
  const active = await api(s, '/emergencies/active');
  if (active.body.data && !['CANCELLED', 'RESOLVED'].includes(active.body.data.status)) await api(s, `/emergencies/${active.body.data.id}/resolve`, { method: 'POST' });
  await go(s, '/dashboard/emergency');
  await click(s, 'Include my location', 'label');
  await fill(s, 'Or describe your area', 'Bole, near the stadium');
  const btn = await s.$('button[aria-describedby=sos-status]');
  for (let i = 0; i < 3; i++) { await btn.click({ delay: 50 }); await sleep(120); }
  await sleep(500);
  await click(s, 'Send');
  await sleep(5000);
  await shot(s, 'd-emergency-active');
  const ev = (await api(s, '/emergencies/active')).body.data;
  assert(ev && ev.locationShared, 'event not created with location');
  assert(ev.lastLocation?.area === 'Bole, near the stadium', 'area not stored');
  assert(ev.notifications.length > 0, 'no notification attempts');
  const statuses = ev.notifications.map((n) => n.status).join(',');
  await click(s, 'Cancel alert');
  await click(s, 'Confirm');
  await sleep(800);
  const closed = (await api(s, `/emergencies/${ev.id}`)).body.data;
  assert(closed.status === 'CANCELLED' && closed.shareExpiresAt === null, 'cancel did not stop sharing');
  return `attempts: ${statuses}; cancelled & sharing stopped`;
});

// ---------------------------------------------------------------- E
await scenario('E Verified responder network', async () => {
  { const c = await newPage(); await login(c, 'demo@safeher.demo', 'SafeHerDemo2026'); const a = (await api(c, '/emergencies/active')).body.data; if (a && !['CANCELLED', 'RESOLVED'].includes(a.status)) await api(c, `/emergencies/${a.id}/resolve`, { method: 'POST' }); }
  const email = `resp${uniq}@example.com`;
  const r = await newPage();
  await go(r, '/responders/apply');
  await fill(r, 'What should we call you?', 'Scenario E Responder');
  await fill(r, 'Email', email);
  await fill(r, 'Password', 'ResponderPass2026');
  await r.type('textarea', 'Completed survivor-centred psychological first aid (fictional scenario).');
  await fill(r, 'Areas I can serve', 'Addis Ababa, Bole');
  await click(r, 'አማርኛ');
  await click(r, 'I will keep everything', 'label');
  await click(r, 'I will never pursue', 'label');
  await click(r, 'Submit application');
  await sleep(700);
  assert((await text(r)).includes('Application received'), 'application not submitted');
  await login(r, email, 'ResponderPass2026');
  assert(r.url().endsWith('/responder'), 'applicant not routed to portal');
  assert((await api(r, '/responder/assignments')).status === 403, 'applicant could list requests');
  assert((await api(r, '/contacts')).status === 403, 'applicant reached survivor data');
  const a = await newPage();
  await login(a, 'admin@safeher.demo', 'SafeHerAdmin2026');
  const list = await api(a, '/admin/responders?status=APPLIED');
  const prof = list.body.data.items.find((x) => x.applicant.email === email);
  await go(a, '/admin/responders');
  await shot(a, 'e-admin-responders');
  for (const action of ['VERIFY_IDENTITY', 'SET_TRAINING', 'APPROVE']) {
    const res = await api(a, `/admin/responders/${prof.id}/review`, { method: 'POST', body: JSON.stringify({ action, reason: 'Scenario E check', ...(action === 'SET_TRAINING' ? { trainingStatus: 'COMPLETED' } : {}) }) });
    assert(res.status === 200, `${action} failed ${res.status}`);
  }
  await login(r, email, 'ResponderPass2026');
  await go(r, '/responder');
  await click(r, 'Go available');
  await sleep(1200);
  await shot(r, 'e-responder-portal');
  // Make our responder the only available one so the offer reaches it deterministically.
  const s = await newPage();
  await login(s, 'demo@safeher.demo', 'SafeHerDemo2026');
  await api(s, '/settings/device', { method: 'PATCH', body: JSON.stringify({ responderAssistEnabled: true }) });
  const ev = await api(s, '/emergencies', { method: 'POST', body: JSON.stringify({ trigger: 'BUTTON', shareLocation: true, requestResponders: true, location: { lat: 9.012, lng: 38.762, accuracyM: 15 } }) });
  assert(ev.status === 201, `SOS failed ${ev.status}`);
  await sleep(1500);
  // Accept through the UI with whichever verified responder received an offer.
  let acceptedBy = null;
  const candidates = [[r, null], ['volunteer@safeher.demo', 'SafeHerResp2026'], ['worker@safeher.demo', 'SafeHerResp2026']];
  for (const [who, pw] of candidates) {
    const page = typeof who === 'string' ? await newPage() : who;
    if (typeof who === 'string') await login(page, who, pw);
    const offers = (await api(page, '/responder/assignments')).body.data ?? [];
    if (!offers.some((x) => x.status === 'OFFERED')) continue;
    await go(page, '/responder');
    await click(page, 'Accept');
    await sleep(800);
    await shot(page, 'e-responder-accepted');
    acceptedBy = typeof who === 'string' ? who : 'scenario responder';
    const second = (await api(page, '/responder/assignments')).body.data.find((x) => x.status === 'ACCEPTED');
    assert(second, 'acceptance not recorded');
    const det = await api(page, `/responder/assignments/${second.id}`);
    assert(det.status === 200 && det.body.data.location?.coords, 'assigned responder cannot see shared location');
    break;
  }
  assert(acceptedBy, 'no responder received an offer');
  const evNow = (await api(s, `/emergencies/${ev.body.data.event.id}`)).body.data;
  assert(evNow.responders.assigned.length === 1, 'survivor does not see exactly one assigned responder');
  const other = await newPage();
  await login(other, 'demo2@safeher.demo', 'SafeHerDemo2026');
  assert((await api(other, `/emergencies/${evNow.id}`)).status === 404, 'other survivor accessed event');
  await go(s, '/dashboard/emergency');
  await sleep(500);
  await shot(s, 'e-survivor-responder');
  await api(s, `/emergencies/${evNow.id}/resolve`, { method: 'POST' });
  await api(s, '/settings/device', { method: 'PATCH', body: JSON.stringify({ responderAssistEnabled: false }) });
  return `applicant untrusted → admin verify/train/approve → available → offered=${evNow.responders.offered + evNow.responders.assigned.length}; assigned: ${evNow.responders.assigned.map((x) => x.firstName).join(',') || '—'} (accepted by ${acceptedBy}); other survivor 404`;
});

// ---------------------------------------------------------------- F
await scenario('F Feature phone (USSD, SMS, IVR simulators)', async () => {
  const s = await newPage();
  await login(s, 'demo@safeher.demo', 'SafeHerDemo2026');
  const act = (await api(s, '/emergencies/active')).body.data;
  if (act && !['CANCELLED', 'RESOLVED'].includes(act.status)) await api(s, `/emergencies/${act.id}/resolve`, { method: 'POST' });
  await go(s, '/simulator');
  await click(s, 'Dial');
  for (const k of ['1', '1', '1']) { await s.type('#sim-input', k); await click(s, 'Reply'); await sleep(300); }
  const scr = await text(s);
  assert(/Alert started/.test(scr), 'USSD alert not started');
  await shot(s, 'f-ussd', false);
  const ev = (await api(s, '/emergencies/active')).body.data;
  assert(ev.trigger === 'USSD' && ev.lastLocation === null, 'USSD event wrong or has location');
  await api(s, `/emergencies/${ev.id}/resolve`, { method: 'POST' });
  const sms = await api(s, '/simulator/sms', { method: 'POST', body: JSON.stringify({ text: 'REPORT 2' }) });
  assert(/Ref \d{8} PIN \d{6}/.test(sms.body.data.reply), 'SMS report reply missing ref/pin');
  const ivr = await api(s, '/simulator/ivr', { method: 'POST', body: JSON.stringify({ digits: '1*3' }) });
  assert(ivr.body.data.simulated === true && /991/.test(ivr.body.data.say), 'IVR info missing');
  await click(s, 'Voice call (IVR)', '[role=tab]');
  await click(s, 'Call');
  await sleep(400);
  await shot(s, 'f-ivr', false);
  return `USSD alert (no location), SMS: "${sms.body.data.reply.slice(0, 40)}…", IVR simulated`;
});

// ---------------------------------------------------------------- G
await scenario('G Multilingual, accessibility, responsive', async () => {
  const p = await newPage();
  const leaks = [];
  for (const lang of ['am', 'om', 'ti', 'en']) {
    await go(p, '/');
    await p.evaluate((l) => localStorage.setItem('sh_lang', l), lang);
    for (const path of ['/', '/report', '/services', '/help-nearby', '/digital-safety', '/responders/apply', '/safety']) {
      await go(p, path);
      const t = await text(p);
      const raw = t.match(/\b(nav|sos|services|landing2?|safeword|responder|common|safetyPlan|nearby|digital|publicReport)\.[a-zA-Z.]+\b/g);
      if (raw) leaks.push(`${lang}${path}: ${raw.slice(0, 3).join(',')}`);
    }
    if (lang !== 'en') await shot(p, `g-landing-${lang}`, false);
  }
  assert(!leaks.length, `raw translation keys: ${leaks.join(' | ')}`);
  // keyboard: first Tab focuses the skip link
  await go(p, '/');
  await p.keyboard.press('Tab');
  const focused = await p.evaluate(() => document.activeElement?.textContent?.trim());
  assert(/Skip to main content/.test(focused), `first tab focused "${focused}"`);
  // accessibility settings
  const s = await newPage();
  await login(s, 'demo@safeher.demo', 'SafeHerDemo2026');
  await go(s, '/dashboard/settings');
  await s.click('[role=switch][id=' + (await s.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === 'High contrast').htmlFor)) + ']');
  await sleep(300);
  const hc = await s.evaluate(() => document.documentElement.classList.contains('hc'));
  await s.$eval('#scale', (el) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, '130');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  const scaleSet = await s.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  assert(scaleSet === '20.8px', `text size not applied (${scaleSet})`);
  await s.click('[role=switch][id=' + (await s.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === 'High contrast').htmlFor)) + ']');
  await api(s, '/settings/device', { method: 'PATCH', body: JSON.stringify({ highContrast: false, textScale: 100 }) });
  // mobile overflow check
  const m = await newPage(360, 740);
  const overflow = [];
  await login(m, 'demo@safeher.demo', 'SafeHerDemo2026');
  for (const path of ['/dashboard', '/dashboard/emergency', '/dashboard/services', '/dashboard/safety-plan', '/dashboard/nearby', '/dashboard/referrals', '/dashboard/settings']) {
    await go(m, path);
    const w = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (w > 1) overflow.push(`${path}(+${w}px)`);
  }
  await shot(m, 'g-mobile-dashboard');
  const mp = await newPage(360, 740);
  for (const path of ['/', '/report', '/help-nearby', '/responders/apply']) {
    await go(mp, path);
    const w = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (w > 1) overflow.push(`${path}(+${w}px)`);
  }
  await shot(mp, 'g-mobile-landing');
  assert(hc, 'high contrast class not applied');
  assert(!overflow.length, `horizontal overflow: ${overflow.join(', ')}`);
  return `4 languages × 7 pages no raw keys; skip link first; high contrast ok; root font at 130% = ${scaleSet}; no overflow at 360px`;
});

// Design screenshots
try {
const d = await newPage();
await go(d, '/');
await shot(d, 'z-landing');
await login(d, 'demo@safeher.demo', 'SafeHerDemo2026');
await shot(d, 'z-dashboard');
await go(d, '/dashboard/safety-plan');
await shot(d, 'z-safety-plan');
await go(d, '/dashboard/nearby');
await click(d, 'Use my location');
await sleep(800);
await click(d, 'Map', '[role=tab]');
await sleep(300);
await shot(d, 'z-nearby-map');
const ad = await newPage();
await login(ad, 'admin@safeher.demo', 'SafeHerAdmin2026');
await sleep(600);
await shot(ad, 'z-admin');
await go(ad, '/admin/system');
await shot(ad, 'z-admin-system');
} catch (e) { console.log('screenshots error:', e.message); }

await browser.close();
console.log(consoleErrors.length ? `CONSOLE ERRORS:\n${consoleErrors.join('\n')}` : 'NO CONSOLE ERRORS');
