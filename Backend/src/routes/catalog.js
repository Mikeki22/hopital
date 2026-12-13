import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, toId } from '../utils.js';

const router = Router();
router.use(authenticate);

const readers = requireRole('ADMIN', 'MEDECIN', 'PHARMACIEN');
const medWriters = requireRole('ADMIN', 'PHARMACIEN');
const adminOnly = requireRole('ADMIN');

function checkPrice(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw bad('Prix invalide');
  return n;
}

// ---------- Médicaments ----------
router.get('/medications', readers, async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const r = await pool.query(
    `SELECT id, name, form, dosage, unit_price, stock_qty, min_stock
     FROM medications
     WHERE deleted_at IS NULL AND ($1 = '' OR name ILIKE '%' || $1 || '%')
     ORDER BY name`,
    [q]
  );
  res.json(r.rows);
});

router.post('/medications', medWriters, async (req, res) => {
  const { name, form, dosage, unit_price, stock_qty = 0, min_stock = 0 } = req.body;
  if (!name) throw bad('Nom requis');
  const r = await pool.query(
    `INSERT INTO medications (name, form, dosage, unit_price, stock_qty, min_stock)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [name, form || null, dosage || null, checkPrice(unit_price), stock_qty, min_stock]
  );
  res.status(201).json(r.rows[0]);
});

router.put('/medications/:id', medWriters, async (req, res) => {
  const id = toId(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE medications SET
       name = COALESCE($1, name), form = COALESCE($2, form), dosage = COALESCE($3, dosage),
       unit_price = COALESCE($4, unit_price), stock_qty = COALESCE($5, stock_qty),
       min_stock = COALESCE($6, min_stock)
     WHERE id = $7 AND deleted_at IS NULL RETURNING *`,
    [b.name ?? null, b.form ?? null, b.dosage ?? null,
     b.unit_price !== undefined ? checkPrice(b.unit_price) : null,
     b.stock_qty ?? null, b.min_stock ?? null, id]
  );
  if (!r.rows[0]) throw notFound('Médicament introuvable');
  res.json(r.rows[0]);
});

router.delete('/medications/:id', medWriters, async (req, res) => {
  const r = await pool.query(
    'UPDATE medications SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id',
    [toId(req.params.id)]
  );
  if (!r.rows[0]) throw notFound('Médicament introuvable');
  res.json({ ok: true });
});

// ---------- Soins ----------
router.get('/care-acts', readers, async (req, res) => {
  // Un médecin ne voit que les soins de son service + les soins généraux
  const serviceFilter = req.user.role === 'MEDECIN' ? req.user.service_id : null;
  const r = await pool.query(
    `SELECT a.id, a.name, a.service_id, s.name AS service, a.unit_price
     FROM care_acts a
     LEFT JOIN services s ON s.id = a.service_id
     WHERE a.deleted_at IS NULL
       AND ($1::int IS NULL OR a.service_id IS NULL OR a.service_id = $1::int)
     ORDER BY a.name`,
    [serviceFilter]
  );
  res.json(r.rows);
});

router.post('/care-acts', adminOnly, async (req, res) => {
  const { name, service_id, unit_price } = req.body;
  if (!name) throw bad('Nom requis');
  const r = await pool.query(
    'INSERT INTO care_acts (name, service_id, unit_price) VALUES ($1,$2,$3) RETURNING *',
    [name, service_id || null, checkPrice(unit_price)]
  );
  res.status(201).json(r.rows[0]);
});

router.put('/care-acts/:id', adminOnly, async (req, res) => {
  const id = toId(req.params.id);
  const b = req.body;
  const r = await pool.query(
    `UPDATE care_acts SET
       name = COALESCE($1, name), service_id = COALESCE($2, service_id),
       unit_price = COALESCE($3, unit_price)
     WHERE id = $4 AND deleted_at IS NULL RETURNING *`,
    [b.name ?? null, b.service_id ?? null,
     b.unit_price !== undefined ? checkPrice(b.unit_price) : null, id]
  );
  if (!r.rows[0]) throw notFound('Soin introuvable');
  res.json(r.rows[0]);
});

router.delete('/care-acts/:id', adminOnly, async (req, res) => {
  const r = await pool.query(
    'UPDATE care_acts SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id',
    [toId(req.params.id)]
  );
  if (!r.rows[0]) throw notFound('Soin introuvable');
  res.json({ ok: true });
});

export default router;
