// Commandes sur la base hébergée (réglages lus dans .env.cloud) : questions au clavier, puis script du serveur.
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

/** Pose chaque question `[variable, texte, secret]` et lance le script avec les réponses en variables d'environnement. */
export async function runCloud(script, questions) {
  process.loadEnvFile(fileURLToPath(new URL('../.env.cloud', import.meta.url)));
  // Sortie que l'on peut rendre muette pendant la saisie d'un mot de passe.
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const answers = {};
  for (const [name, text, secret] of questions) {
    if (secret) process.stdout.write(`${text} (rien ne s’affiche) : `);
    muted = Boolean(secret);
    const answer = await rl.question(secret ? '' : `${text} : `);
    muted = false;
    if (secret) process.stdout.write('\n');
    answers[name] = secret ? answer : answer.trim();
  }
  rl.close();
  const result = spawnSync(process.execPath, ['--import', 'tsx', `src/db/${script}`], {
    cwd: fileURLToPath(new URL('../server/', import.meta.url)), env: { ...process.env, ...answers }, stdio: 'inherit',
  });
  process.exit(result.status ?? 1);
}
