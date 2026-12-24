import { Router } from 'express';
import type pg from 'pg';
import { z } from 'zod';

const schema = z.object({
  reminderLeadMonths: z.number('Délai invalide.').int('Délai invalide.').min(1, 'Délai invalide.').max(24, 'Délai invalide.'),
});

export function settingsRouter(pool: pg.Pool): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { rows } = await pool.query('SELECT reminder_lead_months AS "reminderLeadMonths", currency FROM settings');
    res.json(rows[0]);
  });

  router.put('/', async (req, res) => {
    const data = schema.parse(req.body);
    await pool.query('UPDATE settings SET reminder_lead_months = $1', [data.reminderLeadMonths]);
    res.status(204).end();
  });

  return router;
}
