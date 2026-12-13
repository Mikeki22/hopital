import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, forbidden, toId, assertServiceAccess } from '../utils.js';

const router = Router();
router.use(authenticate);
const front = requireRole('ACCUEIL', 'ADMIN');
const viewers = requireRole('ACCUEIL', 'ADMIN', 'MEDECIN');

// Accueil : enregistrer une venue (constantes + symptômes + orientation)
router.post('/', front, async (req, res) => {
  const b = req.body;
  const patientId = toId(b.patient_id);
  const serviceId = toId(b.service_id);
  if (!b.symptoms) throw bad('Symptômes / motif de la venue requis');

  const p = await pool.query('SELECT 1 FROM patients WHERE id = $1 AND deleted_at IS NULL', [patientId]);
  if (!p.rows[0]) throw notFound('Patient introuvable');
  const s = await pool.query('SELECT 1 FROM services WHERE id = $1 AND is_active = TRUE', [serviceId]);
  if (!s.rows[0]) throw bad('Service inconnu ou désactivé');

  const r = await pool.query(
    `INSERT INTO visits (patient_id, service_id, registered_by, temperature, weight_kg,
                         blood_pressure, heart_rate, symptoms)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [patientId, serviceId, req.user.id, b.temperature || null, b.weight_kg || null,
     b.blood_pressure || null, b.heart_rate || null, b.symptoms]
  );
  res.status(201).json(r.rows[0]);
});

// Liste : filtres ?status= &service_id= &date=AAAA-MM-JJ (le médecin est limité à son service)
router.get('/', viewers, async (req, res) => {
  const status = req.query.status || null;
  const date = req.query.date || null;
  let serviceId = req.query.service_id ? toId(req.query.service_id) : null;

  if (req.user.role === 'MEDECIN') {
    if (!req.user.service_id) throw forbidden('Aucun service assigné à ce médecin');
    serviceId = req.user.service_id;
  }

  const r = await pool.query(
    `SELECT v.id, v.status, v.arrived_at, v.symptoms, v.temperature, v.weight_kg,
            v.service_id, s.name AS service,
            p.id AS patient_id, p.patient_number, p.last_name, p.first_name
     FROM visits v
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = v.service_id
     WHERE ($1::visit_status IS NULL OR v.status = $1::visit_status)
       AND ($2::int IS NULL OR v.service_id = $2::int)
       AND ($3::date IS NULL OR v.arrived_at::date = $3::date)
     ORDER BY v.arrived_at DESC
     LIMIT 200`,
    [status, serviceId, date]
  );
  res.json(r.rows);
});

// Détail d'une visite + allergies et antécédents du patient
router.get('/:id', viewers, async (req, res) => {
  const id = toId(req.params.id);
  const v = await pool.query(
    `SELECT v.*, s.name AS service,
            p.patient_number, p.last_name, p.first_name, p.birth_date, p.sex, p.phone, p.blood_group
     FROM visits v
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = v.service_id
     WHERE v.id = $1`,
    [id]
  );
  const visit = v.rows[0];
  if (!visit) throw notFound('Visite introuvable');
  assertServiceAccess(req.user, visit.service_id);

  const [al, an] = await Promise.all([
    pool.query('SELECT * FROM patient_allergies WHERE patient_id = $1', [visit.patient_id]),
    pool.query('SELECT * FROM patient_antecedents WHERE patient_id = $1', [visit.patient_id]),
  ]);
  res.json({ ...visit, allergies: al.rows, antecedents: an.rows });
});

// Accueil : corriger une visite pas encore prise en charge
router.put('/:id', front, async (req, res) => {
  const id = toId(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE visits SET
       service_id = COALESCE($1, service_id),
       temperature = COALESCE($2, temperature),
       weight_kg = COALESCE($3, weight_kg),
       blood_pressure = COALESCE($4, blood_pressure),
       heart_rate = COALESCE($5, heart_rate),
       symptoms = COALESCE($6, symptoms),
       updated_at = now()
     WHERE id = $7 AND status = 'EN_ATTENTE'
     RETURNING *`,
    [b.service_id ?? null, b.temperature ?? null, b.weight_kg ?? null,
     b.blood_pressure ?? null, b.heart_rate ?? null, b.symptoms ?? null, id]
  );
  if (!r.rows[0]) throw bad('Visite introuvable ou déjà prise en charge');
  res.json(r.rows[0]);
});

// Annuler (seulement si en attente)
router.delete('/:id', front, async (req, res) => {
  const id = toId(req.params.id);
  const r = await pool.query(
    `UPDATE visits SET status = 'ANNULEE', updated_at = now()
     WHERE id = $1 AND status = 'EN_ATTENTE' RETURNING id`,
    [id]
  );
  if (!r.rows[0]) throw bad('Visite introuvable ou déjà prise en charge');
  res.json({ ok: true });
});

// Médecin : commencer la consultation
router.patch('/:id/start', requireRole('MEDECIN'), async (req, res) => {
  const id = toId(req.params.id);
  const r = await pool.query(
    `UPDATE visits SET status = 'EN_CONSULTATION', updated_at = now()
     WHERE id = $1 AND service_id = $2 AND status = 'EN_ATTENTE' RETURNING id, status`,
    [id, req.user.service_id]
  );
  if (!r.rows[0]) throw bad('Visite introuvable, déjà commencée, ou hors de ton service');
  res.json(r.rows[0]);
});

export default router;
