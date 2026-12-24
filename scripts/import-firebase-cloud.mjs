// Copie les données de l'ancienne application (Firebase) vers la base hébergée, encore vide. Firebase n'est pas modifié.
// Usage : node scripts/import-firebase-cloud.mjs
import { runCloud } from './cloud.mjs';

await runCloud('import-firebase.ts', [
  ['FIREBASE_EMAIL', 'E-mail du compte de l’ancienne application'], ['FIREBASE_PASSWORD', 'Son mot de passe', true],
]);
