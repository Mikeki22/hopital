import { Router } from 'express';
import bcrypt from 'bcrypt';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, toId } from '../utils.js';

const router = Router();
router.use(authenticate, requireRole('ADMIN'));

router.get('/', async (req, res) => {
  const r = await pool.query(
    `SELECT u.id, u.username, u.full_name, u.email, u.phone,
            ro.code AS role, u.service_id, s.name AS service, u.is_active
     FROM users u
     JOIN roles ro ON ro.id = u.role_id
     LEFT JOIN services s ON s.id = u.service_id
     WHERE u.deleted_at IS NULL
     ORDER BY u.id`
  );
  res.json(r.rows);
});

router.post('/', async (req, res) => {
  const { username, full_name, password, role, service_id, email, phone } = req.body;
  if (!username || !full_name || !password || !role) {
    throw bad('Identifiant, nom, mot de passe et rôle requis');
  }
  if (password.length < 8) throw bad('Mot de passe : 8 caractères minimum');
  if (role === 'MEDECIN' && !service_id) throw bad('Un médecin doit être rattaché à un service');

  const roleRow = await pool.query('SELECT id FROM roles WHERE code = $1', [role]);
  if (!roleRow.rows[0]) throw bad('Rôle inconnu');

  const hash = await bcrypt.hash(password, 10);
  const r = await pool.query(
    `INSERT INTO users (username, full_name, email, phone, password_hash, role_id, service_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, username, full_name`,
    [username, full_name, email || null, phone || null, hash, roleRow.rows[0].id, service_id || null]
  );
  res.status(201).json(r.rows[0]);
});

router.put('/:id', async (req, res) => {
  const id = toId(req.params.id);
  const { full_name, email, phone, role, service_id, is_active, password } = req.body;

  let roleId = null;
  if (role) {
    const rr = await pool.query('SELECT id FROM roles WHERE code = $1', [role]);
    if (!rr.rows[0]) throw bad('Rôle inconnu');
    roleId = rr.rows[0].id;
  }
  let hash = null;
  if (password) {
    if (password.length < 8) throw bad('Mot de passe : 8 caractères minimum');
    hash = await bcrypt.hash(password, 10);
  }

  const r = await pool.query(
    `UPDATE users SET
       full_name = COALESCE($1, full_name),
       email = COALESCE($2, email),
       phone = COALESCE($3, phone),
       role_id = COALESCE($4, role_id),
       service_id = COALESCE($5, service_id),
       is_active = COALESCE($6, is_active),
       password_hash = COALESCE($7, password_hash),
       updated_at = now()
     WHERE id = $8 AND deleted_at IS NULL
     RETURNING id, username, full_name`,
    [full_name ?? null, email ?? null, phone ?? null, roleId, service_id ?? null, is_active ?? null, hash, id]
  );
  if (!r.rows[0]) throw notFound('Utilisateur introuvable');
  res.json(r.rows[0]);
});

router.delete('/:id', async (req, res) => {
  const id = toId(req.params.id);
  if (id === req.user.id) throw bad('Tu ne peux pas supprimer ton propre compte');
  const r = await pool.query(
    `UPDATE users SET deleted_at = now(), is_active = FALSE
     WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
    [id]
  );
  if (!r.rows[0]) throw notFound('Utilisateur introuvable');
  res.json({ ok: true });
});

export default router;
