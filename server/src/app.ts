import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type pg from 'pg';
import { ZodError } from 'zod';
import { requireAuth } from './auth.js';
import { now } from './clock.js';
import { config } from './config.js';
import { HttpError } from './errors.js';
import { attachmentsRouter } from './routes/attachments.js';
import { authRouter } from './routes/auth.js';
import { contractsRouter } from './routes/contracts.js';
import { dashboardRouter } from './routes/dashboard.js';
import { settingsRouter } from './routes/settings.js';
import { usersRouter } from './routes/users.js';

export function createApp(pool: pg.Pool) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use('/api', (_req, res, next) => {
    // Données personnelles : jamais mises en cache par un intermédiaire.
    res.set('Cache-Control', 'no-store');
    // L'interface se règle sur ce jour, pas sur l'horloge de l'appareil.
    res.set('X-Server-Day', now().day);
    next();
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'base indisponible' });
    }
  });

  // Avant la lecture du JSON : ces requêtes contiennent un fichier.
  app.use('/api/attachments', requireAuth(pool), attachmentsRouter(pool));

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use('/api/auth', authRouter(pool));
  app.use('/api/contracts', requireAuth(pool), contractsRouter(pool));
  app.use('/api/dashboard', requireAuth(pool), dashboardRouter(pool));
  app.use('/api/settings', requireAuth(pool), settingsRouter(pool));
  app.use('/api/users', requireAuth(pool, 'administrateur'), usersRouter(pool));

  app.use('/api', (_req, res) => {
    res.status(404).json({ message: 'Ressource introuvable' });
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ZodError) {
      res.status(400).json({ message: error.issues[0]?.message ?? 'Données invalides.' });
    } else if (error instanceof HttpError) {
      res.status(error.status).json({ message: error.message });
    } else if (error?.type === 'entity.too.large') {
      res.status(413).json({ message: 'Fichier trop lourd : 2 Mo au maximum.' });
    } else if (error?.status >= 400 && error?.status < 500) {
      res.status(error.status).json({ message: 'Requête invalide.' });
    } else {
      console.error(error);
      res.status(500).json({ message: 'Une erreur est survenue.' });
    }
  };
  app.use(onError);

  return app;
}
