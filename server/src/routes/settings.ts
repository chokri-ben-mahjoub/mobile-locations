import { Router } from 'express';
import type pg from 'pg';
import { z } from 'zod';

const schema = z.object({
  reminderLeadMonths: z.number('Délai invalide.').int('Délai invalide.').min(1, 'Délai invalide.').max(24, 'Délai invalide.').optional(),
  ownerName: z.string().trim().max(100, 'Nom trop long.').optional(),
});

export function settingsRouter(pool: pg.Pool): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { rows } = await pool.query('SELECT reminder_lead_months AS "reminderLeadMonths", currency, owner_name AS "ownerName" FROM settings');
    res.json(rows[0]);
  });

  router.put('/', async (req, res) => {
    const data = schema.parse(req.body);
    await pool.query(
      'UPDATE settings SET reminder_lead_months = coalesce($1, reminder_lead_months), owner_name = coalesce($2, owner_name)',
      [data.reminderLeadMonths, data.ownerName],
    );
    res.status(204).end();
  });

  return router;
}
