import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { pendingDispatches } from '../src/services/emergency.service.js';

let app: Express | null = null;
export const getApp = () => (app ??= createApp());

/** A cookie-keeping client that automatically echoes the CSRF token like the SPA does. */
export class Client {
  agent = request.agent(getApp());
  csrf = '';

  async init() {
    const res = await this.agent.get('/api/auth/csrf');
    this.csrf = res.body.data.csrfToken;
    return this;
  }
  private refreshCsrf(res: request.Response) {
    const set = res.headers['set-cookie'] as unknown as string[] | undefined;
    const c = set?.find((s) => s.startsWith('sh_csrf='));
    if (c) this.csrf = c.split(';')[0].split('=')[1];
    return res;
  }
  get(url: string) {
    return this.agent.get(url);
  }
  async post(url: string, body?: object) {
    return this.refreshCsrf(await this.agent.post(url).set('x-csrf-token', this.csrf).send(body ?? {}));
  }
  async patch(url: string, body?: object) {
    return this.refreshCsrf(await this.agent.patch(url).set('x-csrf-token', this.csrf).send(body ?? {}));
  }
  async put(url: string, body?: object) {
    return this.refreshCsrf(await this.agent.put(url).set('x-csrf-token', this.csrf).send(body ?? {}));
  }
  async delete(url: string) {
    return this.refreshCsrf(await this.agent.delete(url).set('x-csrf-token', this.csrf));
  }
  async login(email: string, password: string) {
    const res = await this.post('/api/auth/login', { email, password });
    if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
    return this;
  }
}

export const DEMO = {
  admin: ['admin@safeher.demo', 'SafeHerAdmin2026'] as const,
  survivor: ['demo@safeher.demo', 'SafeHerDemo2026'] as const,
  org: ['org@safeher.demo', 'SafeHerOrg2026'] as const,
  clinic: ['clinic@safeher.demo', 'SafeHerOrg2026'] as const,
};

export async function as(who: keyof typeof DEMO) {
  const c = await new Client().init();
  return c.login(...DEMO[who]);
}

let n = 0;
export async function newSurvivor(extra: Record<string, unknown> = {}) {
  const c = await new Client().init();
  n += 1;
  const email = `test${Date.now()}${n}@example.com`;
  const res = await c.post('/api/auth/register', {
    email,
    password: 'CorrectHorse42',
    displayName: `Tester ${n}`,
    preferredLanguage: 'en',
    acceptTerms: true,
    ...extra,
  });
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  return Object.assign(c, { email, userId: res.body.data.user.id as string });
}

/** Wait for background notification dispatch + simulated delivery receipts. */
export async function settle(ms = 150) {
  await Promise.all([...pendingDispatches]);
  await new Promise((r) => setTimeout(r, ms));
  await Promise.all([...pendingDispatches]);
}
