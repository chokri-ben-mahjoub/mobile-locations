import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from '../db/pool.js';
import { HttpError } from '../errors.js';
import { email, personName, role, uuid } from '../validation.js';

const createSchema = z.object({ firstName: personName, lastName: personName, email, role });
const updateSchema = createSchema.extend({ isActive: z.boolean() });

const temporary = () => randomBytes(9).toString('base64url');

const duplicate = (error: { code?: string }) => {
  if (error.code === '23505') throw new HttpError(409, 'Cette adresse e-mail est déjà utilisée.');
  throw error;
};

/** Comptes, réservés aux administrateurs (contrôlé dans app.ts). */
export function usersRouter(pool: pg.Pool): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT id, first_name AS "firstName", last_name AS "lastName", email, role, is_active AS "isActive",
              must_change_password AS "mustChangePassword" FROM users ORDER BY last_name, first_name`,
    );
    res.json(rows);
  });

  router.post('/', async (req, res) => {
    const data = createSchema.parse(req.body);
    const temporaryPassword = temporary();
    await pool.query(
      'INSERT INTO users (first_name, last_name, email, role, password_hash) VALUES ($1, $2, $3, $4, $5)',
      [data.firstName, data.lastName, data.email.toLowerCase(), data.role, await bcrypt.hash(temporaryPassword, 12)],
    ).catch(duplicate);
    res.status(201).json({ temporaryPassword });
  });

  router.put('/:id', async (req, res) => {
    const id = uuid.parse(req.params.id);
    const data = updateSchema.parse(req.body);
    // Un administrateur ne peut pas se couper lui-même l'accès : il en reste donc toujours un.
    if (id === req.account!.id && (data.role !== 'administrateur' || !data.isActive)) {
      throw new HttpError(400, 'Vous ne pouvez pas retirer vos propres droits ni désactiver votre compte.');
    }
    await transaction(pool, async (client) => {
      const { rowCount } = await client.query(
        'UPDATE users SET first_name = $2, last_name = $3, email = $4, role = $5, is_active = $6 WHERE id = $1',
        [id, data.firstName, data.lastName, data.email.toLowerCase(), data.role, data.isActive],
      );
      if (!rowCount) throw new HttpError(404, 'Utilisateur introuvable.');
      if (!data.isActive) await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [id]);
    }).catch(duplicate);
    res.status(204).end();
  });

  /** Remplace un mot de passe oublié par un mot de passe provisoire et ferme les sessions ouvertes. */
  router.post('/:id/password', async (req, res) => {
    const id = uuid.parse(req.params.id);
    if (id === req.account!.id) throw new HttpError(400, 'Changez votre propre mot de passe dans les réglages.');
    const temporaryPassword = temporary();
    const hash = await bcrypt.hash(temporaryPassword, 12);
    await transaction(pool, async (client) => {
      const { rowCount } = await client.query(
        `UPDATE users SET password_hash = $2, password_version = password_version + 1, must_change_password = true
          WHERE id = $1`, [id, hash],
      );
      if (!rowCount) throw new HttpError(404, 'Utilisateur introuvable.');
      await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [id]);
    });
    res.json({ temporaryPassword });
  });

  return router;
}
