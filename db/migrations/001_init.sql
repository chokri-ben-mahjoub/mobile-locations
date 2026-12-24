CREATE TYPE user_role AS ENUM ('administrateur', 'gestionnaire');
CREATE TYPE bill_type AS ENUM ('steg', 'sonede');
CREATE TYPE attachment_category AS ENUM ('contrat', 'cin', 'etat_lieux', 'autre');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text NOT NULL,
  role user_role NOT NULL DEFAULT 'gestionnaire',
  is_active boolean NOT NULL DEFAULT true,
  password_hash text NOT NULL,
  password_version integer NOT NULL DEFAULT 0,
  must_change_password boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email ON users (lower(email));

CREATE TABLE refresh_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX refresh_tokens_user ON refresh_tokens (user_id);

-- Une seule ligne.
CREATE TABLE settings (
  only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  reminder_lead_months integer NOT NULL DEFAULT 1 CHECK (reminder_lead_months BETWEEN 1 AND 24),
  currency text NOT NULL DEFAULT 'TND'
);
INSERT INTO settings DEFAULT VALUES;

CREATE TABLE contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_name text NOT NULL,
  unit_number text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  monthly_amount numeric(12,3) NOT NULL CHECK (monthly_amount >= 0),
  steg_meter text,
  sonede_meter text,
  notes text NOT NULL DEFAULT '',
  -- Locataire sorti : le local est en attente. La date de sortie est inconnue pour les contrats repris de Firebase.
  archived boolean NOT NULL DEFAULT false,
  vacated_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contracts_dates CHECK (end_date >= start_date),
  CHECK (archived OR vacated_on IS NULL)
);
CREATE INDEX contracts_unit ON contracts (lower(unit_number));

-- Une ligne par mois payé ; `month` est le premier jour du mois.
CREATE TABLE rent_payments (
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  amount numeric(12,3) NOT NULL CHECK (amount >= 0),
  paid_on date NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (contract_id, month)
);
CREATE INDEX rent_payments_month ON rent_payments (month);

CREATE TABLE utility_bills (
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  type bill_type NOT NULL,
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  amount numeric(12,3) CHECK (amount >= 0),
  paid_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (contract_id, type, month)
);

CREATE TABLE attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  category attachment_category NOT NULL,
  name text NOT NULL,
  mime text NOT NULL,
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attachments_contract ON attachments (contract_id, created_at);
