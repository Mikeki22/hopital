import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, toId } from '../utils.js';

const router = Router();
router.use(authenticate);

// Liste des services : tout utilisateur connecté
router.get('/', async (req, res) => {
  const r = await pool.query('SELECT id, code, name, is_active FROM services ORDER BY name');
  res.json(r.rows);
});

router.post('/', requireRole('ADMIN'), async (req, res) => {
  const { code, name } = req.body;
  if (!code || !name) throw bad('Code et nom requis');
  const r = await pool.query(
    'INSERT INTO services (code, name) VALUES ($1, $2) RETURNING id, code, name, is_active',
    [code.toUpperCase().replace(/\s+/g, '_'), name]
  );
  res.status(201).json(r.rows[0]);
});

router.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = toId(req.params.id);
  const { name, is_active } = req.body;
  const r = await pool.query(
    `UPDATE services SET name = COALESCE($1, name), is_active = COALESCE($2, is_active)
     WHERE id = $3 RETURNING id, code, name, is_active`,
    [name ?? null, is_active ?? null, id]
  );
  if (!r.rows[0]) throw notFound('Service introuvable');
  res.json(r.rows[0]);
});

// "Supprimer" = désactiver (les anciennes visites gardent leur service)
router.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = toId(req.params.id);
  const r = await pool.query('UPDATE services SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!r.rows[0]) throw notFound('Service introuvable');
  res.json({ ok: true });
});

export default router;
