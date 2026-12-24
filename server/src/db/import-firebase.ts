// Reprend les données de l'ancienne application (Firebase) dans une base PostgreSQL vide. Ne modifie rien dans Firebase.
// Variables : FIREBASE_EMAIL et FIREBASE_PASSWORD, le compte partagé de l'ancienne application.
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { now } from '../clock.js';
import { detectType } from '../files.js';
import { uuid } from '../validation.js';
import { migrate } from './migrate.js';
import { createPool, transaction } from './pool.js';

const PROJECT = 'locatrack-app';
// Identifiant public de l'application web Firebase, pas un secret.
const API_KEY = 'AIzaSyAEk0Y6-LsDXoaFJAB_XTTOo32VU0I3-Mc';

type Value = {
  stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; timestampValue?: string;
};
export interface FirebaseDocument { name: string; fields?: Record<string, Value> }
export interface FirebaseData {
  contracts: FirebaseDocument[]; payments: FirebaseDocument[]; utilityBills: FirebaseDocument[];
  attachments: FirebaseDocument[]; settings: FirebaseDocument[];
}

const idOf = (d: FirebaseDocument) => d.name.split('/').pop()!;
const text = (d: FirebaseDocument, key: string) => d.fields?.[key]?.stringValue?.trim() ?? '';
const number = (d: FirebaseDocument, key: string) => {
  const v = d.fields?.[key];
  const n = v?.doubleValue ?? (v?.integerValue === undefined ? undefined : Number(v.integerValue));
  return n === undefined || !Number.isFinite(n) ? undefined : n;
};
/** Firebase garde un instant ; l'ancienne application y rangeait minuit, heure de Tunis. */
const day = (d: FirebaseDocument, key: string) => {
  const v = d.fields?.[key]?.timestampValue;
  return v ? now(new Date(v)).day : undefined;
};
/** Le mois est écrit à la fin de l'identifiant, sans ambiguïté de fuseau. */
const monthOf = (d: FirebaseDocument) => /-(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(idOf(d))?.[1] ?? day(d, 'month')?.slice(0, 7);

/** Insère tout ou rien ; renvoie les nombres repris et la liste de ce qui a été écarté ou corrigé. */
export async function importData(client: pg.PoolClient, data: FirebaseData) {
  await client.query('LOCK TABLE contracts IN SHARE ROW EXCLUSIVE MODE');
  if ((await client.query('SELECT 1 FROM contracts LIMIT 1')).rowCount) {
    throw new Error('La base contient déjà des contrats : le transfert se fait une seule fois, sur une base vide.');
  }
  const warnings: string[] = [];
  const counts = { contracts: 0, payments: 0, bills: 0, attachments: 0 };
  const known = new Set<string>();

  for (const d of data.contracts) {
    const id = idOf(d);
    const start = day(d, 'startDate');
    const end = day(d, 'endDate');
    const label = `Contrat « ${text(d, 'tenantName')} » (local ${text(d, 'unitNumber')})`;
    if (!uuid.safeParse(id).success || !start || !end) {
      warnings.push(`${label} écarté : identifiant ou dates illisibles (${id}).`);
      continue;
    }
    const rent = number(d, 'monthlyAmount') ?? 0;
    if (rent < 0) warnings.push(`${label} : loyer négatif remplacé par 0.`);
    if (end < start) warnings.push(`${label} : date de fin ${end} antérieure au début, remplacée par ${start}.`);
    await client.query(
      `INSERT INTO contracts (id, tenant_name, unit_number, start_date, end_date, monthly_amount, steg_meter, sonede_meter,
                              notes, archived, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, coalesce($11::timestamptz, now()))`,
      [id, text(d, 'tenantName'), text(d, 'unitNumber'), start, end < start ? start : end, Math.max(0, rent),
        text(d, 'stegMeter') || null, text(d, 'sonedeMeter') || null, text(d, 'notes'),
        d.fields?.archived?.booleanValue ?? false, d.fields?.createdAt?.timestampValue ?? null],
    );
    known.add(id);
    counts.contracts += 1;
  }

  // L'ancienne application laissait les paiements des contrats supprimés : ils n'ont plus de propriétaire.
  const owned = (d: FirebaseDocument, kind: string) => {
    if (known.has(text(d, 'contractId'))) return true;
    warnings.push(`${kind} ${idOf(d)} écarté : son contrat n'existe plus.`);
    return false;
  };

  for (const d of data.payments) {
    if (!owned(d, 'Paiement')) continue;
    const month = monthOf(d);
    const amount = number(d, 'amount') ?? 0;
    if (!month || amount < 0) { warnings.push(`Paiement ${idOf(d)} écarté : mois ou montant illisible.`); continue; }
    const { rowCount } = await client.query(
      `INSERT INTO rent_payments (contract_id, month, amount, paid_on, notes) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [text(d, 'contractId'), `${month}-01`, amount, day(d, 'paidDate') ?? `${month}-01`, text(d, 'notes')],
    );
    if (rowCount) counts.payments += 1;
    else warnings.push(`Paiement ${idOf(d)} écarté : ce mois est déjà payé.`);
  }

  for (const d of data.utilityBills) {
    if (!owned(d, 'Facture')) continue;
    const month = monthOf(d);
    const amount = number(d, 'amount') ?? null;
    const type = text(d, 'type') || 'steg';
    if (!month || !['steg', 'sonede'].includes(type) || (amount ?? 0) < 0) {
      warnings.push(`Facture ${idOf(d)} écartée : mois, type ou montant illisible.`);
      continue;
    }
    const { rowCount } = await client.query(
      `INSERT INTO utility_bills (contract_id, type, month, amount, paid_on) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [text(d, 'contractId'), type, `${month}-01`, amount, day(d, 'paidDate') ?? `${month}-01`],
    );
    if (rowCount) counts.bills += 1;
    else warnings.push(`Facture ${idOf(d)} écartée : ce mois est déjà réglé.`);
  }

  for (const d of data.attachments) {
    if (!owned(d, 'Pièce jointe')) continue;
    const content = Buffer.from(text(d, 'data'), 'base64');
    const type = detectType(content);
    if (!type) { warnings.push(`Pièce jointe ${idOf(d)} écartée : format non reconnu.`); continue; }
    const kind = ['contrat', 'cin', 'etat_lieux'].includes(text(d, 'category')) ? text(d, 'category') : 'autre';
    const created = d.fields?.createdAt?.timestampValue ?? null;
    await client.query(
      `INSERT INTO attachments (contract_id, category, name, mime, content, created_at)
       VALUES ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now()))`,
      [text(d, 'contractId'), kind, `${kind}-${day(d, 'createdAt') ?? 'sans-date'}.${type.extension}`, type.mime, content, created],
    );
    counts.attachments += 1;
  }

  const settings = data.settings.find((d) => idOf(d) === 'app');
  if (settings) {
    const lead = Math.min(24, Math.max(1, Math.round(number(settings, 'reminderLeadMonths') ?? 1)));
    await client.query('UPDATE settings SET reminder_lead_months = $1, currency = $2', [lead, text(settings, 'currency') || 'TND']);
  }
  return { counts, warnings };
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json() as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Firebase a refusé la demande : ${body.error?.message ?? res.status}`);
  return body;
}

async function fetchData(email: string, password: string): Promise<FirebaseData> {
  const { idToken } = await call<{ idToken: string }>(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const list = async (collection: string, pageSize = 300) => {
    const documents: FirebaseDocument[] = [];
    let pageToken = '';
    do {
      const query = new URLSearchParams({ pageSize: String(pageSize), ...(pageToken && { pageToken }) });
      const page = await call<{ documents?: FirebaseDocument[]; nextPageToken?: string }>(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}?${query}`,
        { headers: { Authorization: `Bearer ${idToken}` } },
      );
      documents.push(...page.documents ?? []);
      pageToken = page.nextPageToken ?? '';
    } while (pageToken);
    return documents;
  };
  return {
    contracts: await list('contracts'), payments: await list('payments'), utilityBills: await list('utilityBills'),
    // Chaque photo pèse jusqu'à 1 Mo : petites pages.
    attachments: await list('attachments', 10), settings: await list('settings'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { FIREBASE_EMAIL, FIREBASE_PASSWORD } = process.env;
  if (!FIREBASE_EMAIL || !FIREBASE_PASSWORD) throw new Error('FIREBASE_EMAIL et FIREBASE_PASSWORD sont requis.');
  await migrate();
  const pool = createPool();
  try {
    const data = await fetchData(FIREBASE_EMAIL, FIREBASE_PASSWORD);
    const { counts, warnings } = await transaction(pool, (client) => importData(client, data));
    console.log(`Repris : ${counts.contracts} contrats sur ${data.contracts.length}, ${counts.payments} paiements sur ${data.payments.length}, `
      + `${counts.bills} factures sur ${data.utilityBills.length}, ${counts.attachments} pièces jointes sur ${data.attachments.length}.`);
    if (warnings.length) console.log(`\nÀ vérifier (${warnings.length}) :\n- ${warnings.join('\n- ')}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
