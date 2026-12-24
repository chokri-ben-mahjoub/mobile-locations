import { Router } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { now } from '../clock.js';
import { transaction } from '../db/pool.js';
import { HttpError } from '../errors.js';
import { trackedMonths } from '../stats.js';
import { amount, billType, isoDate, month, phone, uuid } from '../validation.js';

const meter = z.string().trim().max(60).nullish().transform((v) => v || null);
const contractSchema = z.object({
  tenantName: z.string().trim().min(1, 'Nom du locataire requis.').max(150),
  unitNumber: z.string().trim().min(1, 'Numéro de local requis.').max(60),
  startDate: isoDate, endDate: isoDate, monthlyAmount: amount,
  stegMeter: meter, sonedeMeter: meter,
  notes: z.string().trim().max(5000).default(''),
  // Absent d'une page ouverte avant la mise à jour : le numéro enregistré est gardé.
  phone: phone.optional(),
}).refine((c) => c.endDate >= c.startDate, 'La date de fin doit suivre la date de début.');
const paymentSchema = z.object({ amount, paidOn: isoDate });
const billSchema = z.object({ amount: amount.nullish().transform((v) => v ?? null), paidOn: isoDate });

const COLUMNS = `c.id, c.tenant_name AS "tenantName", c.unit_number AS "unitNumber", c.start_date AS "startDate",
  c.end_date AS "endDate", c.monthly_amount::float8 AS "monthlyAmount", c.steg_meter AS "stegMeter",
  c.sonede_meter AS "sonedeMeter", c.notes, c.phone, c.archived, c.vacated_on AS "vacatedOn"`;

const values = (c: z.infer<typeof contractSchema>) =>
  [c.tenantName, c.unitNumber, c.startDate, c.endDate, c.monthlyAmount, c.stegMeter, c.sonedeMeter, c.notes, c.phone];

export function contractsRouter(pool: pg.Pool): Router {
  const router = Router();

  /** Tous les contrats, avec le dernier règlement de chaque poste. */
  router.get('/', async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS},
              (SELECT max(paid_on) FROM rent_payments p WHERE p.contract_id = c.id) AS "lastRent",
              (SELECT max(paid_on) FROM utility_bills b WHERE b.contract_id = c.id AND b.type = 'steg') AS "lastSteg",
              (SELECT max(paid_on) FROM utility_bills b WHERE b.contract_id = c.id AND b.type = 'sonede') AS "lastSonede",
              EXISTS (SELECT 1 FROM rent_payments p WHERE p.contract_id = c.id AND p.month = date_trunc('month', $1::date)::date)
                AS "paidThisMonth"
         FROM contracts c ORDER BY c.end_date, c.unit_number`,
      [now().day],
    );
    res.json(rows);
  });

  router.get('/:id', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const [contract, payments, bills, attachments, history] = await Promise.all([
      pool.query(`SELECT ${COLUMNS} FROM contracts c WHERE c.id = $1`, [id]),
      pool.query(
        `SELECT to_char(month, 'YYYY-MM') AS month, amount::float8 AS amount, paid_on AS "paidOn"
           FROM rent_payments WHERE contract_id = $1 ORDER BY month DESC`, [id],
      ),
      pool.query(
        `SELECT type, to_char(month, 'YYYY-MM') AS month, amount::float8 AS amount, paid_on AS "paidOn"
           FROM utility_bills WHERE contract_id = $1 ORDER BY month DESC`, [id],
      ),
      pool.query(
        `SELECT id, category, name, mime, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
           FROM attachments WHERE contract_id = $1 ORDER BY created_at DESC`, [id],
      ),
      pool.query(
        `SELECT ${COLUMNS} FROM contracts c
          WHERE lower(trim(c.unit_number)) = (SELECT lower(trim(unit_number)) FROM contracts WHERE id = $1)
          ORDER BY c.start_date DESC, c.created_at DESC`, [id],
      ),
    ]);
    if (!contract.rows[0]) throw new HttpError(404, 'Contrat introuvable.');
    res.json({
      ...contract.rows[0], months: trackedMonths(contract.rows[0], now().day),
      payments: payments.rows, bills: bills.rows, attachments: attachments.rows, unitHistory: history.rows,
    });
  });

  router.post('/', async (req, res) => {
    const { rows } = await pool.query(
      `INSERT INTO contracts (tenant_name, unit_number, start_date, end_date, monthly_amount, steg_meter, sonede_meter, notes, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, coalesce($9, '')) RETURNING id`,
      values(contractSchema.parse(req.body)),
    );
    res.status(201).json(rows[0]);
  });

  router.put('/:id', async (req, res) => {
    const { rowCount } = await pool.query(
      `UPDATE contracts SET tenant_name = $2, unit_number = $3, start_date = $4, end_date = $5, monthly_amount = $6,
              steg_meter = $7, sonede_meter = $8, notes = $9, phone = coalesce($10, phone) WHERE id = $1`,
      [uuid.parse(req.params.id), ...values(contractSchema.parse(req.body))],
    );
    if (!rowCount) throw new HttpError(404, 'Contrat introuvable.');
    res.status(204).end();
  });

  /** Locataire sorti (local en attente), ou contrat réactivé. */
  router.put('/:id/vacant', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { vacant } = z.object({ vacant: z.boolean() }).parse(req.body);
    await transaction(pool, async (client) => {
      if (!vacant) {
        const { rowCount } = await client.query(
          `SELECT 1 FROM contracts c JOIN contracts o ON lower(trim(o.unit_number)) = lower(trim(c.unit_number))
            WHERE c.id = $1 AND o.id <> c.id AND NOT o.archived`, [id],
        );
        if (rowCount) throw new HttpError(409, 'Ce local a déjà un nouveau locataire.');
      }
      const { rowCount } = await client.query(
        `UPDATE contracts SET archived = $2,
                vacated_on = CASE WHEN NOT $2 THEN NULL WHEN archived THEN vacated_on ELSE $3::date END WHERE id = $1`,
        [id, vacant, now().day],
      );
      if (!rowCount) throw new HttpError(404, 'Contrat introuvable.');
    });
    res.status(204).end();
  });

  router.delete('/:id', async (req, res) => {
    await pool.query('DELETE FROM contracts WHERE id = $1', [uuid.parse(req.params.id)]);
    res.status(204).end();
  });

  const missing = (error: { code?: string }) => {
    if (error.code === '23503') throw new HttpError(404, 'Contrat introuvable.');
    throw error;
  };

  router.put('/:id/payments/:month', async (req, res) => {
    const data = paymentSchema.parse(req.body);
    await pool.query(
      `INSERT INTO rent_payments (contract_id, month, amount, paid_on) VALUES ($1, $2, $3, $4)
       ON CONFLICT (contract_id, month) DO UPDATE SET amount = EXCLUDED.amount, paid_on = EXCLUDED.paid_on`,
      [uuid.parse(req.params.id), month.parse(req.params.month), data.amount, data.paidOn],
    ).catch(missing);
    res.status(204).end();
  });

  router.delete('/:id/payments/:month', async (req, res) => {
    await pool.query('DELETE FROM rent_payments WHERE contract_id = $1 AND month = $2',
      [uuid.parse(req.params.id), month.parse(req.params.month)]);
    res.status(204).end();
  });

  router.put('/:id/bills/:type/:month', async (req, res) => {
    const data = billSchema.parse(req.body);
    await pool.query(
      `INSERT INTO utility_bills (contract_id, type, month, amount, paid_on) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (contract_id, type, month) DO UPDATE SET amount = EXCLUDED.amount, paid_on = EXCLUDED.paid_on`,
      [uuid.parse(req.params.id), billType.parse(req.params.type), month.parse(req.params.month), data.amount, data.paidOn],
    ).catch(missing);
    res.status(204).end();
  });

  router.delete('/:id/bills/:type/:month', async (req, res) => {
    await pool.query('DELETE FROM utility_bills WHERE contract_id = $1 AND type = $2 AND month = $3',
      [uuid.parse(req.params.id), billType.parse(req.params.type), month.parse(req.params.month)]);
    res.status(204).end();
  });

  return router;
}
