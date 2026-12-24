// Crée le premier administrateur. Variables : ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRST_NAME, ADMIN_LAST_NAME.
import bcrypt from 'bcryptjs';
import { email, newPassword, personName } from '../validation.js';
import { migrate } from './migrate.js';
import { createPool } from './pool.js';

const address = email.parse(process.env.ADMIN_EMAIL).toLowerCase();
const password = newPassword.parse(process.env.ADMIN_PASSWORD);
const firstName = personName.parse(process.env.ADMIN_FIRST_NAME || 'Admin');
const lastName = personName.parse(process.env.ADMIN_LAST_NAME || 'LocaTrack');

await migrate();
const pool = createPool();
try {
  const { rowCount } = await pool.query(
    `INSERT INTO users (first_name, last_name, email, role, password_hash, must_change_password)
     VALUES ($1, $2, $3, 'administrateur', $4, false) ON CONFLICT DO NOTHING`,
    [firstName, lastName, address, await bcrypt.hash(password, 12)],
  );
  console.log(rowCount ? 'Administrateur créé.' : 'Un compte existe déjà avec cette adresse.');
} finally {
  await pool.end();
}
