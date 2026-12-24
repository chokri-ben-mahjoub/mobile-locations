# Architecture — LocaTrack

```
React (Vite, Tailwind) ──HTTPS/JSON──▶ API Express ──SQL──▶ PostgreSQL
        Vercel                            Render               Neon
```

Même architecture que l'application de gestion des ressources humaines (Équipage).

## Base de données

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "session"
  contracts ||--o{ rent_payments : "loyers payés"
  contracts ||--o{ utility_bills : "factures réglées"
  contracts ||--o{ attachments : "pièces jointes"
  settings
```

| Table | Contenu principal |
|---|---|
| `users` | identité, rôle, état du compte, mot de passe haché |
| `refresh_tokens` | empreintes des sessions |
| `contracts` | locataire, local, dates, loyer, compteurs, notes ; `archived` et `vacated_on` quand le locataire est sorti |
| `rent_payments` | une ligne par contrat et par mois payé |
| `utility_bills` | une ligne par contrat, compteur (STEG ou SONEDE) et mois réglé |
| `attachments` | photos et PDF, 2 Mo au maximum, 20 par contrat |
| `settings` | délai de rappel, devise et nom du propriétaire (une seule ligne) |

Schéma complet : [`db/migrations/001_init.sql`](../db/migrations/001_init.sql). Une évolution s'écrit dans un nouveau fichier numéroté, jamais dans un fichier déjà appliqué.

## Règles

- Un mois sans ligne dans `rent_payments` est impayé. Un contrat est suivi de son premier mois jusqu'au mois en cours, ou jusqu'à la sortie du locataire.
- Un local n'est pas une table : c'est le numéro écrit sur les contrats, comparé sans majuscules ni espaces autour. Un nouveau locataire est un nouveau contrat ; l'ancien reste dans l'historique du local avec ses paiements.
- Un contrat expire à sa date de fin. Il est signalé « Expire bientôt » à partir du délai choisi dans les réglages.
- « Aujourd'hui » est le jour du serveur, dans le fuseau `APP_TZ`.

## Sécurité

- Jeton d'accès de 15 minutes gardé en mémoire, jeton de session de 30 jours à usage unique dans un cookie `httpOnly`.
- Changer ou remplacer un mot de passe ferme les autres sessions. Vingt tentatives de connexion au maximum par quart d'heure et par visiteur.
- L'API vérifie le compte et le rôle à chaque requête ; les fichiers sont reconnus à leur contenu.

## Textes

Le français écrit dans le code sert de clé (`t('…')`). `client/check-i18n.mjs` arrête la construction si une traduction arabe ou anglaise manque, messages du serveur compris.
