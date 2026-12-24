import { z } from 'zod';

export const email = z.email('Adresse e-mail invalide.').max(200);
export const newPassword = z.string()
  .min(10, 'Le mot de passe doit contenir au moins 10 caractères.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Mot de passe trop long.');
export const personName = z.string().trim().min(2, 'Nom trop court.').max(60);
export const role = z.enum(['administrateur', 'gestionnaire'], 'Rôle invalide.');
export const isoDate = z.iso.date('Date invalide.');
/** Mois AAAA-MM, converti en premier jour du mois. */
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois invalide.').transform((m) => `${m}-01`);
export const uuid = z.uuid('Identifiant invalide.');
export const amount = z.number('Montant invalide.').min(0, 'Montant invalide.').max(99_999_999, 'Montant invalide.');
/** Numéro tunisien à 8 chiffres, ou international avec + ou 00 ; vide s'il est inconnu. */
export const phone = z.string().trim().max(30, 'Numéro de téléphone invalide.')
  .refine((v) => !v || /^(\d{8}|(\+|00)[1-9]\d{7,14})$/.test(v.replace(/[\s().-]/g, '')), 'Numéro de téléphone invalide.');
export const billType = z.enum(['steg', 'sonede'], 'Compteur invalide.');
export const category = z.enum(['contrat', 'cin', 'etat_lieux', 'autre'], 'Type de document invalide.');
