import { Router } from 'express';
import type pg from 'pg';
import { now } from '../clock.js';
import { computeStats, type StatContract, type StatPayment } from '../stats.js';

export function dashboardRouter(pool: pg.Pool): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const [contracts, payments] = await Promise.all([
      pool.query<StatContract>(
        `SELECT id, unit_number AS "unitNumber", start_date AS "startDate", end_date AS "endDate",
                monthly_amount::float8 AS "monthlyAmount", archived, vacated_on AS "vacatedOn" FROM contracts`,
      ),
      pool.query<StatPayment>(
        `SELECT contract_id AS "contractId", to_char(month, 'YYYY-MM') AS month, amount::float8 AS amount FROM rent_payments`,
      ),
    ]);
    res.json(computeStats(contracts.rows, payments.rows, now().day));
  });

  return router;
}
