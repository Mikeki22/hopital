import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, forbidden, toId, withTransaction } from '../utils.js';

const router = Router();
router.use(authenticate);
const front = requireRole('ACCUEIL', 'ADMIN');

// Recherche : ?q=nom, prénom, téléphone ou numéro de patient
router.get('/', front, async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const r = await pool.query(
    `SELECT id, patient_number, last_name, first_name,
            to_char(birth_date, 'YYYY-MM-DD') AS birth_date, sex, phone
     FROM patients
     WHERE deleted_at IS NULL
       AND ($1 = '' OR last_name ILIKE '%' || $1 || '%' OR first_name ILIKE '%' || $1 || '%'
            OR phone ILIKE '%' || $1 || '%' OR patient_number ILIKE '%' || $1 || '%')
     ORDER BY last_name, first_name
     LIMIT 50`,
    [q]
  );
  res.json(r.rows);
});

// Fiche complète (un médecin ne voit que les patients de son service)
router.get('/:id', requireRole('ACCUEIL', 'ADMIN', 'MEDECIN'), async (req, res) => {
  const id = toId(req.params.id);
  const p = await pool.query(
    `SELECT id, patient_number, last_name, first_name,
            to_char(birth_date, 'YYYY-MM-DD') AS birth_date, sex, phone, address,
            emergency_contact_name, emergency_contact_phone, blood_group
     FROM patients WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!p.rows[0]) throw notFound('Patient introuvable');

  if (req.user.role === 'MEDECIN') {
    const ok = await pool.query(
      'SELECT 1 FROM visits WHERE patient_id = $1 AND service_id = $2 LIMIT 1',
      [id, req.user.service_id]
    );
    if (!ok.rows[0]) throw forbidden("Ce patient n'a pas de visite dans ton service");
  }

  const [al, an] = await Promise.all([
    pool.query('SELECT * FROM patient_allergies WHERE patient_id = $1 ORDER BY id', [id]),
    pool.query('SELECT * FROM patient_antecedents WHERE patient_id = $1 ORDER BY id', [id]),
  ]);
  res.json({ ...p.rows[0], allergies: al.rows, antecedents: an.rows });
});

// Création : fiche patient + allergies + antécédents en une fois
router.post('/', front, async (req, res) => {
  const b = req.body;
  if (!b.last_name || !b.first_name) throw bad('Nom et prénom requis');

  const patient = await withTransaction(async (c) => {
    const ins = await c.query(
      `INSERT INTO patients (patient_number, last_name, first_name, birth_date, sex, phone,
                             address, emergency_contact_name, emergency_contact_phone,
                             blood_group, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        'T' + randomUUID().replaceAll('-', '').slice(0, 15),
        b.last_name, b.first_name, b.birth_date || null, b.sex || null, b.phone || null,
        b.address || null, b.emergency_contact_name || null, b.emergency_contact_phone || null,
        b.blood_group || null, req.user.id,
      ]
    );
    const id = ins.rows[0].id;
    const number = `P-${new Date().getFullYear()}-${String(id).padStart(6, '0')}`;
    await c.query('UPDATE patients SET patient_number = $1 WHERE id = $2', [number, id]);

    for (const a of b.allergies || []) {
      if (!a.allergen) continue;
      await c.query(
        'INSERT INTO patient_allergies (patient_id, allergen, reaction, severity) VALUES ($1,$2,$3,$4)',
        [id, a.allergen, a.reaction || null, a.severity || null]
      );
    }
    for (const a of b.antecedents || []) {
      if (!a.description) continue;
      await c.query(
        'INSERT INTO patient_antecedents (patient_id, category, description, noted_at) VALUES ($1,$2,$3,$4)',
        [id, a.category || 'MEDICAL', a.description, a.noted_at || null]
      );
    }
    return { id, patient_number: number };
  });
  res.status(201).json(patient);
});

router.put('/:id', front, async (req, res) => {
  const id = toId(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE patients SET
       last_name = COALESCE($1, last_name),
       first_name = COALESCE($2, first_name),
       birth_date = COALESCE($3, birth_date),
       sex = COALESCE($4, sex),
       phone = COALESCE($5, phone),
       address = COALESCE($6, address),
       emergency_contact_name = COALESCE($7, emergency_contact_name),
       emergency_contact_phone = COALESCE($8, emergency_contact_phone),
       blood_group = COALESCE($9, blood_group),
       updated_at = now()
     WHERE id = $10 AND deleted_at IS NULL
     RETURNING id, patient_number`,
    [b.last_name ?? null, b.first_name ?? null, b.birth_date ?? null, b.sex ?? null,
     b.phone ?? null, b.address ?? null, b.emergency_contact_name ?? null,
     b.emergency_contact_phone ?? null, b.blood_group ?? null, id]
  );
  if (!r.rows[0]) throw notFound('Patient introuvable');
  res.json(r.rows[0]);
});

router.delete('/:id', front, async (req, res) => {
  const id = toId(req.params.id);
  const r = await pool.query(
    'UPDATE patients SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id',
    [id]
  );
  if (!r.rows[0]) throw notFound('Patient introuvable');
  res.json({ ok: true });
});

// Allergies
router.post('/:id/allergies', front, async (req, res) => {
  const id = toId(req.params.id);
  const { allergen, reaction, severity } = req.body;
  if (!allergen) throw bad('Allergène requis');
  const r = await pool.query(
    `INSERT INTO patient_allergies (patient_id, allergen, reaction, severity)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [id, allergen, reaction || null, severity || null]
  );
  res.status(201).json(r.rows[0]);
});

router.delete('/:id/allergies/:allergyId', front, async (req, res) => {
  const r = await pool.query(
    'DELETE FROM patient_allergies WHERE id = $1 AND patient_id = $2 RETURNING id',
    [toId(req.params.allergyId), toId(req.params.id)]
  );
  if (!r.rows[0]) throw notFound();
  res.json({ ok: true });
});

// Antécédents
router.post('/:id/antecedents', front, async (req, res) => {
  const id = toId(req.params.id);
  const { category, description, noted_at } = req.body;
  if (!description) throw bad('Description requise');
  const r = await pool.query(
    `INSERT INTO patient_antecedents (patient_id, category, description, noted_at)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [id, category || 'MEDICAL', description, noted_at || null]
  );
  res.status(201).json(r.rows[0]);
});

router.delete('/:id/antecedents/:antId', front, async (req, res) => {
  const r = await pool.query(
    'DELETE FROM patient_antecedents WHERE id = $1 AND patient_id = $2 RETURNING id',
    [toId(req.params.antId), toId(req.params.id)]
  );
  if (!r.rows[0]) throw notFound();
  res.json({ ok: true });
});

export default router;
