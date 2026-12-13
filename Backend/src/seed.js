
import bcrypt from 'bcrypt';
import { pool } from './db.js';

const PASSWORD = 'Hopital2026!';
const hash = await bcrypt.hash(PASSWORD, 10);

async function roleId(code) {
  return (await pool.query('SELECT id FROM roles WHERE code = $1', [code])).rows[0].id;
}
async function serviceId(code) {
  return (await pool.query('SELECT id FROM services WHERE code = $1', [code])).rows[0].id;
}

const users = [
  ['accueil1', 'Agent Accueil', 'ACCUEIL', null],
  ['dr.pediatre', 'Dr Pédiatre', 'MEDECIN', 'PEDIATRIE'],
  ['dr.chirurgien', 'Dr Chirurgien', 'MEDECIN', 'CHIRURGIE'],
  ['pharma1', 'Pharmacien', 'PHARMACIEN', null],
];
for (const [username, name, role, service] of users) {
  await pool.query(
    `INSERT INTO users (username, full_name, password_hash, role_id, service_id)
     VALUES ($1,$2,$3,$4,$5) ON CONFLICT (username) DO NOTHING`,
    [username, name, hash, await roleId(role), service ? await serviceId(service) : null]
  );
}

const meds = await pool.query('SELECT COUNT(*) FROM medications');
if (Number(meds.rows[0].count) === 0) {
  const list = [
    ['Paracétamol', 'Comprimé', '500 mg', 0.5, 200],
    ['Amoxicilline', 'Gélule', '500 mg', 1.2, 150],
    ['Sérum physiologique', 'Flacon', '500 ml', 2, 50],
    ['Ibuprofène', 'Comprimé', '400 mg', 0.8, 100],
  ];
  for (const [n, f, d, p, s] of list) {
    await pool.query(
      'INSERT INTO medications (name, form, dosage, unit_price, stock_qty, min_stock) VALUES ($1,$2,$3,$4,$5,10)',
      [n, f, d, p, s]
    );
  }
}

const acts = await pool.query('SELECT COUNT(*) FROM care_acts');
if (Number(acts.rows[0].count) === 0) {
  const list = [['Consultation', 5], ['Pansement', 3], ['Injection', 2], ['Perfusion', 8]];
  for (const [n, p] of list) {
    await pool.query('INSERT INTO care_acts (name, unit_price) VALUES ($1,$2)', [n, p]);
  }
}

console.log('Données de test créées. Mot de passe des comptes de test :', PASSWORD);
await pool.end();
