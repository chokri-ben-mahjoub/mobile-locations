// Crée le premier administrateur sur la base hébergée. Usage : node scripts/create-admin-cloud.mjs
import { runCloud } from './cloud.mjs';

await runCloud('create-admin.ts', [
  ['ADMIN_FIRST_NAME', 'Votre prénom'], ['ADMIN_LAST_NAME', 'Votre nom'], ['ADMIN_EMAIL', 'Votre adresse e-mail'],
  ['ADMIN_PASSWORD', 'Mot de passe, 10 caractères minimum', true],
]);
