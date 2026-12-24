-- Téléphone du locataire, pour les rappels WhatsApp, et nom imprimé sur les quittances.
ALTER TABLE contracts ADD COLUMN phone text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN owner_name text NOT NULL DEFAULT '';
