# LocaTrack — gestion des contrats de location

Contrats, loyers, factures STEG/SONEDE, pièces jointes, échéances, analyses et exports, en français, arabe et anglais. Deux rôles : Administrateur (gère aussi les comptes) et Gestionnaire.

Base de données, écrans et règles : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Démarrage local

Prérequis : Node.js 24, Docker Desktop.

1. Copier `.env.example` vers `.env` et remplir les valeurs.
2. `docker compose up -d --wait`
3. `cd server`, puis `npm install`, `npm run migrate`, `npm run dev`
4. Dans un second terminal : `cd client`, puis `npm install`, `npm run dev`
5. Ouvrir http://localhost:5176

Premier compte en local : dans `server`, définir `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME` et `ADMIN_LAST_NAME`, puis `npm run create-admin`.

## Tests

`cd server` puis `npm test`. La base `locatrack_test` est recréée à chaque exécution.

`cd client`, `npm run build` puis `npm run preview` sert l'interface construite avec les en-têtes de sécurité de Vercel (http://localhost:4176).

## Production

| Partie | Hébergeur | Réglages |
|---|---|---|
| Base | Neon | chaîne de connexion dans `.env.cloud` (non versionné) |
| API | Render (`render.yaml`) | `DATABASE_URL` à saisir, `JWT_SECRET` généré |
| Interface | Vercel (dossier `client`) | adresse de l'API dans `client/vercel.json` |

### Première mise en ligne

1. **Neon** : créer un projet (région Francfort), copier `.env.cloud.example` vers `.env.cloud` et y coller la chaîne de connexion.
2. **Render** : New → Blueprint, choisir ce dépôt, saisir `DATABASE_URL`. Relever l'adresse attribuée au service.
3. **`client/vercel.json`** : l'adresse doit être exactement celle donnée par Render. Render ajoute un suffixe si le nom est déjà pris ; une mauvaise adresse enverrait les mots de passe au service de quelqu'un d'autre.
4. **Vercel** : importer ce dépôt avec `client` comme dossier racine (Root Directory).
5. `cd server`, `npm install`, puis depuis la racine : `node scripts/create-admin-cloud.mjs`
6. Reprendre les données : `node scripts/import-firebase-cloud.mjs` (voir ci-dessous).

Ensuite, chaque fusion dans `main` déploie l'API et l'interface. La vérification GitHub (`.github/workflows/verification.yml`) lance les tests et les constructions sur chaque pull request ; la rendre obligatoire dans la protection de la branche `main`.

Les prévisualisations Vercel utilisent l'API et la base de production. Les migrations s'appliquent au démarrage de l'API. L'offre gratuite de Render met l'API en veille après un moment sans visite : le premier accès peut prendre environ une minute.

### Reprise des données Firebase

`import-firebase-cloud.mjs` se connecte avec le compte de l'ancienne application et copie contrats, paiements, factures, pièces jointes et réglages vers la base Neon, qui doit être vide. Firebase est seulement lu. Le script annonce combien d'éléments sont repris sur combien, et liste ceux qui sont écartés ou corrigés. Ne plus rien saisir dans l'ancienne application après cette copie : elle ne se fait qu'une fois.

## Ancienne application

Les dossiers `lib`, `android`, `web`, `assets`, `test` et les fichiers `pubspec.*`, `firebase.*`, `firestore.*` sont l'ancienne application Flutter/Firebase. Ils sont à supprimer une fois les données reprises et vérifiées.
