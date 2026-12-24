import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';
import { config } from '../config.js';

const dir = new URL('../../../db/migrations/', import.meta.url);

/**
 * Applique les migrations manquantes, toutes ou aucune. Le verrou dure le temps de la transaction :
 * il reste valable derrière le répartiteur de connexions de Neon, contrairement à un verrou de session.
 */
export async function migrate(connectionString = config.databaseUrl()): Promise<void> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    // Deux démarrages simultanés ne doivent pas appliquer la même migration.
    await client.query('SELECT pg_advisory_xact_lock(728102)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const done = new Set(rows.map((r) => r.name));
    const files = (await readdir(fileURLToPath(dir))).filter((f) => f.endsWith('.sql') && !done.has(f)).sort();
    for (const name of files) {
      await client.query(await readFile(new URL(name, dir), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
    await client.query('COMMIT');
    for (const name of files) console.log(`Migration appliquée : ${name}`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await migrate();
}
