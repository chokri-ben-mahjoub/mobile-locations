import { Router } from 'express';
import type pg from 'pg';
import { transaction } from '../db/pool.js';
import { HttpError } from '../errors.js';
import { fileBody, receivedFile } from '../files.js';
import { category, uuid } from '../validation.js';

const MAX_FILES = 20;

export function attachmentsRouter(pool: pg.Pool): Router {
  const router = Router();

  router.post('/contract/:contractId', fileBody, async (req, res) => {
    const contractId = uuid.parse(req.params.contractId);
    const kind = category.parse(req.query.category);
    const file = receivedFile(req);
    await transaction(pool, async (client) => {
      const contract = await client.query('SELECT 1 FROM contracts WHERE id = $1 FOR UPDATE', [contractId]);
      if (!contract.rowCount) throw new HttpError(404, 'Contrat introuvable.');
      const { rows } = await client.query('SELECT count(*)::int AS n FROM attachments WHERE contract_id = $1', [contractId]);
      if (rows[0].n >= MAX_FILES) throw new HttpError(409, '20 pièces jointes au maximum par contrat.');
      await client.query(
        'INSERT INTO attachments (contract_id, category, name, mime, content) VALUES ($1, $2, $3, $4, $5)',
        [contractId, kind, file.name, file.mime, file.content],
      );
    });
    res.status(201).json({});
  });

  router.get('/:id', async (req, res) => {
    const { rows } = await pool.query('SELECT name, mime, content FROM attachments WHERE id = $1', [uuid.parse(req.params.id)]);
    if (!rows[0]) throw new HttpError(404, 'Document introuvable.');
    res.attachment(rows[0].name).type(rows[0].mime).send(rows[0].content);
  });

  router.delete('/:id', async (req, res) => {
    await pool.query('DELETE FROM attachments WHERE id = $1', [uuid.parse(req.params.id)]);
    res.status(204).end();
  });

  return router;
}
