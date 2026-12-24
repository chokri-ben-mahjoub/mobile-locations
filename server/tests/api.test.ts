import bcrypt from 'bcryptjs';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { now } from '../src/clock.js';
import { config } from '../src/config.js';
import { importData, type FirebaseData } from '../src/db/import-firebase.js';
import { migrate } from '../src/db/migrate.js';
import { createPool, transaction } from '../src/db/pool.js';

const url = new URL(config.databaseUrl());
url.pathname = '/locatrack_test';
let pool: pg.Pool;
let app: ReturnType<typeof createApp>;
let token = '';

const PASSWORD = 'motdepasse-de-test';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const today = now().day;
const month = today.slice(0, 7);
const call = (method: 'get' | 'post' | 'put' | 'delete', path: string, body?: object, as = token) =>
  request(app)[method](`/api${path}`).set('Authorization', `Bearer ${as}`).send(body);
const login = (email: string, password = PASSWORD) => request(app).post('/api/auth/login').send({ email, password });
const contract = (extra: object = {}) => ({
  tenantName: 'محمد بن صالح', unitNumber: 'A1-1', startDate: '2026-01-15', endDate: '2030-01-14', monthlyAmount: 450.5,
  stegMeter: '123', sonedeMeter: '', notes: '', ...extra,
});
const create = async (extra?: object): Promise<string> => {
  const res = await call('post', '/contracts', contract(extra));
  expect(res.status).toBe(201);
  return res.body.id;
};

beforeAll(async () => {
  const admin = new pg.Client({ connectionString: config.databaseUrl() });
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS locatrack_test WITH (FORCE)');
  await admin.query('CREATE DATABASE locatrack_test');
  await admin.end();
  // Deux démarrages simultanés, comme lors d'un déploiement.
  await Promise.all([migrate(url.href), migrate(url.href)]);
  pool = createPool(url.href);
  app = createApp(pool);
  await pool.query(
    `INSERT INTO users (first_name, last_name, email, role, password_hash, must_change_password)
     VALUES ('Ada', 'Admin', 'admin@test.fr', 'administrateur', $1, false)`, [await bcrypt.hash(PASSWORD, 4)],
  );
  token = (await login('admin@test.fr')).body.accessToken;
});
afterAll(() => pool.end());

describe('connexion', () => {
  it('refuse tout accès sans jeton', async () => {
    for (const path of ['/contracts', '/dashboard', '/settings', '/users', '/attachments/00000000-0000-4000-8000-000000000000']) {
      expect((await request(app).get(`/api${path}`)).status, path).toBe(401);
    }
    expect((await login('admin@test.fr', 'faux')).status).toBe(401);
    expect((await login('inconnu@test.fr')).status).toBe(401);
  });

  it('renouvelle la session une seule fois par jeton', async () => {
    const cookie = (await login('admin@test.fr')).get('Set-Cookie')![0]!;
    expect(cookie).toMatch(/HttpOnly/);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });
});

describe('utilisateurs', () => {
  it('crée un gestionnaire, qui choisit son mot de passe et ne gère pas les comptes', async () => {
    const body = { firstName: 'Gina', lastName: 'Gest', email: 'gina@test.fr', role: 'gestionnaire' };
    const created = await call('post', '/users', body);
    expect(created.status).toBe(201);
    expect((await call('post', '/users', { ...body, email: 'GINA@test.fr' })).status).toBe(409);
    const first = (await login('gina@test.fr', created.body.temporaryPassword)).body;
    expect((await call('get', '/contracts', undefined, first.accessToken)).status).toBe(403);
    const changed = await call('post', '/auth/password',
      { currentPassword: created.body.temporaryPassword, newPassword: PASSWORD }, first.accessToken);
    const gina = changed.body.accessToken;
    expect((await call('get', '/contracts', undefined, gina)).status).toBe(200);
    expect((await call('get', '/users', undefined, gina)).status).toBe(403);
    expect((await call('get', '/contracts', undefined, first.accessToken)).status).toBe(401);

    expect((await call('post', `/users/${first.user.id}/password`)).status).toBe(200);
    expect((await call('get', '/contracts', undefined, gina)).status).toBe(401);
    expect((await call('put', `/users/${first.user.id}`, { ...body, isActive: false })).status).toBe(204);
  });

  it('empêche l’administrateur de se retirer ses droits', async () => {
    const me = (await login('admin@test.fr')).body.user;
    const body = { firstName: 'Ada', lastName: 'Admin', email: 'admin@test.fr', role: 'gestionnaire', isActive: true };
    expect((await call('put', `/users/${me.id}`, body)).status).toBe(400);
  });
});

describe('contrats', () => {
  it('valide la saisie', async () => {
    expect((await call('post', '/contracts', contract({ endDate: '2025-01-01' }))).status).toBe(400);
    expect((await call('post', '/contracts', contract({ monthlyAmount: -1 }))).status).toBe(400);
    expect((await call('post', '/contracts', contract({ tenantName: ' ' }))).status).toBe(400);
    expect((await call('get', '/contracts/pas-un-id')).status).toBe(400);
  });

  it('garde le téléphone du locataire et refuse un numéro invalide', async () => {
    for (const phone of ['12', '98 123 45a', '0612345678']) expect((await call('post', '/contracts', contract({ phone }))).status, phone).toBe(400);
    const id = await create({ phone: '98 123 456' });
    const phoneOf = async () => (await call('get', `/contracts/${id}`)).body.phone;
    expect((await call('put', `/contracts/${id}`, contract())).status).toBe(204);
    expect(await phoneOf()).toBe('98 123 456');
    expect((await call('put', `/contracts/${id}`, contract({ phone: '+33 6 12 34 56 78' }))).status).toBe(204);
    expect(await phoneOf()).toBe('+33 6 12 34 56 78');
    expect((await call('put', `/contracts/${id}`, contract({ phone: '' }))).status).toBe(204);
    expect(await phoneOf()).toBe('');
    await call('delete', `/contracts/${id}`);
  });

  it('suit loyers et factures', async () => {
    const id = await create();
    for (let i = 0; i < 2; i += 1) {
      expect((await call('put', `/contracts/${id}/payments/${month}`, { amount: 450.5, paidOn: today })).status).toBe(204);
    }
    expect((await call('put', `/contracts/${id}/bills/steg/${month}`, { amount: null, paidOn: today })).status).toBe(204);
    expect((await call('put', `/contracts/${id}/bills/gaz/${month}`, { paidOn: today })).status).toBe(400);
    const row = (await call('get', '/contracts')).body.find((c: { id: string }) => c.id === id);
    expect(row).toMatchObject({ tenantName: 'محمد بن صالح', monthlyAmount: 450.5, sonedeMeter: null, paidThisMonth: true, lastRent: today, lastSteg: today, lastSonede: null });
    const detail = (await call('get', `/contracts/${id}`)).body;
    expect(detail.payments).toEqual([{ month, amount: 450.5, paidOn: today }]);
    expect(detail.months[0]).toBe(month);
    expect(detail.months.at(-1)).toBe('2026-01');
    expect((await call('get', '/dashboard')).body).toMatchObject({ yearCollected: 450.5, unpaidIds: [] });
    await call('delete', `/contracts/${id}/payments/${month}`);
    expect((await call('get', '/dashboard')).body.unpaidIds).toEqual([id]);
    await call('delete', `/contracts/${id}`);
    expect((await call('put', `/contracts/${id}/payments/${month}`, { amount: 1, paidOn: today })).status).toBe(404);
  });

  it('garde l’historique d’un local reloué', async () => {
    const old = await create({ unitNumber: 'B2' });
    await call('put', `/contracts/${old}/payments/${month}`, { amount: 100, paidOn: today });
    expect((await call('put', `/contracts/${old}/vacant`, { vacant: true })).status).toBe(204);
    expect((await call('get', `/contracts/${old}`)).body).toMatchObject({ archived: true, vacatedOn: today });
    const next = await create({ unitNumber: 'b2 ', tenantName: 'Suivant' });
    const detail = (await call('get', `/contracts/${next}`)).body;
    expect(detail.unitHistory.map((c: { id: string }) => c.id).sort()).toEqual([old, next].sort());
    expect((await call('put', `/contracts/${old}/vacant`, { vacant: false })).status).toBe(409);
    await call('delete', `/contracts/${next}`);
    expect((await call('put', `/contracts/${old}/vacant`, { vacant: false })).status).toBe(204);
    await call('delete', `/contracts/${old}`);
  });

  it('range les pièces jointes et refuse les autres formats', async () => {
    const id = await create();
    const send = (content: Buffer, category = 'cin') => request(app).post(`/api/attachments/contract/${id}?category=${category}`)
      .set('Authorization', `Bearer ${token}`).set('Content-Type', 'image/jpeg')
      .set('X-Nom-Fichier', encodeURIComponent('بطاقة.jpg')).send(content);
    expect((await send(JPEG)).status).toBe(201);
    expect((await send(Buffer.from('<html>'))).status).toBe(400);
    expect((await send(JPEG, 'x')).status).toBe(400);
    expect((await send(Buffer.concat([JPEG, Buffer.alloc(2 * 1024 * 1024)]))).status).toBe(413);
    const [file] = (await call('get', `/contracts/${id}`)).body.attachments;
    expect(file).toMatchObject({ category: 'cin', name: 'بطاقة.jpg', mime: 'image/jpeg' });
    const got = await call('get', `/attachments/${file.id}`);
    expect(got.body).toEqual(JPEG);
    expect((await call('delete', `/attachments/${file.id}`)).status).toBe(204);
    await call('delete', `/contracts/${id}`);
  });
});

describe('réglages', () => {
  it('modifie le délai de rappel et le nom du propriétaire séparément', async () => {
    expect((await call('put', '/settings', { reminderLeadMonths: 0 })).status).toBe(400);
    expect((await call('put', '/settings', { reminderLeadMonths: 3 })).status).toBe(204);
    expect((await call('put', '/settings', { ownerName: ' Ali Ben Salah ' })).status).toBe(204);
    expect((await call('get', '/settings')).body).toEqual({ reminderLeadMonths: 3, currency: 'TND', ownerName: 'Ali Ben Salah' });
  });
});

describe('transfert depuis Firebase', () => {
  const A = '11111111-1111-4111-8111-111111111111';
  const B = '22222222-2222-4222-8222-222222222222';
  const doc = (collection: string, id: string, fields: object) => ({ name: `projects/p/databases/(default)/documents/${collection}/${id}`, fields });
  const s = (stringValue: string) => ({ stringValue });
  const at = (timestampValue: string) => ({ timestampValue });
  const data = {
    contracts: [
      doc('contracts', A, {
        tenantName: s('علي'), unitNumber: s('A1'), monthlyAmount: { doubleValue: 300.5 }, stegMeter: { nullValue: null },
        startDate: at('2025-12-31T23:00:00Z'), endDate: at('2026-12-31T23:00:00Z'), archived: { booleanValue: false },
      }),
      doc('contracts', B, {
        tenantName: s('Ancien'), unitNumber: s('A2'), monthlyAmount: { integerValue: '200' },
        startDate: at('2025-06-01T10:00:00Z'), endDate: at('2025-01-01T10:00:00Z'), archived: { booleanValue: true },
      }),
    ],
    payments: [
      doc('payments', `${A}-2026-01`, { contractId: s(A), month: at('2025-12-31T23:00:00Z'), amount: { integerValue: '300' }, paidDate: at('2026-01-03T09:00:00Z') }),
      doc('payments', 'orphelin-2026-01', { contractId: s('supprime'), month: at('2025-12-31T23:00:00Z'), amount: { integerValue: '1' } }),
    ],
    utilityBills: [doc('utilityBills', `${A}-sonede-2026-02`, { contractId: s(A), type: s('sonede'), amount: { nullValue: null }, paidDate: at('2026-02-10T09:00:00Z') })],
    attachments: [
      doc('attachments', 'p1', { contractId: s(A), category: s('cin'), data: s(JPEG.toString('base64')), createdAt: at('2026-01-02T09:00:00Z') }),
      doc('attachments', 'p2', { contractId: s(A), category: s('cin'), data: s('AAAA') }),
    ],
    settings: [doc('settings', 'app', { reminderLeadMonths: { integerValue: '2' }, currency: s('TND') })],
  } as unknown as FirebaseData;

  it('reprend tout ce qui est lisible et signale le reste', async () => {
    const { counts, warnings } = await transaction(pool, (client) => importData(client, data));
    expect(counts).toEqual({ contracts: 2, payments: 1, bills: 1, attachments: 1 });
    // Date de fin corrigée, paiement orphelin, image illisible.
    expect(warnings).toHaveLength(3);
    const a = (await call('get', `/contracts/${A}`)).body;
    expect(a).toMatchObject({
      tenantName: 'علي', startDate: '2026-01-01', endDate: '2027-01-01', monthlyAmount: 300.5,
      payments: [{ month: '2026-01', amount: 300, paidOn: '2026-01-03' }],
      bills: [{ type: 'sonede', month: '2026-02', amount: null, paidOn: '2026-02-10' }],
    });
    expect((await call('get', `/attachments/${a.attachments[0].id}`)).body).toEqual(JPEG);
    expect((await call('get', '/settings')).body.reminderLeadMonths).toBe(2);
  });

  it('refuse un second transfert', async () => {
    await expect(transaction(pool, (client) => importData(client, data))).rejects.toThrow(/déjà des contrats/);
  });
});
