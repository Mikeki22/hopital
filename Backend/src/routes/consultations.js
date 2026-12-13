import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, toId, assertServiceAccess, withTransaction } from '../utils.js';

const router = Router();
router.use(authenticate);

async function loadConsultation(visitId) {
  const c = await pool.query('SELECT * FROM consultations WHERE visit_id = $1', [visitId]);
  if (!c.rows[0]) return null;
  const items = await pool.query(
    `SELECT ci.id, ci.item_type, ci.medication_id, ci.care_act_id, ci.quantity,
            ci.unit_price, ci.instructions, ci.dispensed,
            COALESCE(m.name, a.name) AS name
     FROM consultation_items ci
     LEFT JOIN medications m ON m.id = ci.medication_id
     LEFT JOIN care_acts a ON a.id = ci.care_act_id
     WHERE ci.consultation_id = $1 ORDER BY ci.id`,
    [c.rows[0].id]
  );
  return { ...c.rows[0], items: items.rows };
}

router.get('/visit/:visitId', requireRole('MEDECIN', 'ADMIN'), async (req, res) => {
  const visitId = toId(req.params.visitId);
  const v = await pool.query('SELECT service_id FROM visits WHERE id = $1', [visitId]);
  if (!v.rows[0]) throw notFound('Visite introuvable');
  assertServiceAccess(req.user, v.rows[0].service_id);
  res.json(await loadConsultation(visitId));
});

// Médecin : diagnostic + médicaments + soins (remplace le contenu précédent)
// Body : { diagnosis, notes, send_to_pharmacy, items: [{ type: "MEDICAMENT"|"SOIN", id, quantity, instructions }] }
router.put('/visit/:visitId', requireRole('MEDECIN'), async (req, res) => {
  const visitId = toId(req.params.visitId);
  const { diagnosis, notes, items = [], send_to_pharmacy = true } = req.body;
  if (!Array.isArray(items)) throw bad('items doit être une liste');

  const result = await withTransaction(async (c) => {
    const v = await c.query('SELECT id, service_id, status FROM visits WHERE id = $1 FOR UPDATE', [visitId]);
    const visit = v.rows[0];
    if (!visit) throw notFound('Visite introuvable');
    assertServiceAccess(req.user, visit.service_id);
    if (['CLOTUREE', 'ANNULEE'].includes(visit.status)) {
      throw bad('Cette visite est terminée, elle ne peut plus être modifiée');
    }

    const con = await c.query(
      `INSERT INTO consultations (visit_id, doctor_id, diagnosis, notes)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (visit_id) DO UPDATE
         SET diagnosis = EXCLUDED.diagnosis, notes = EXCLUDED.notes, updated_at = now()
       RETURNING id`,
      [visitId, req.user.id, diagnosis || null, notes || null]
    );
    const consultationId = con.rows[0].id;

    const dispensed = await c.query(
      'SELECT 1 FROM consultation_items WHERE consultation_id = $1 AND dispensed = TRUE LIMIT 1',
      [consultationId]
    );
    if (dispensed.rows[0]) throw bad('Des produits ont déjà été délivrés, modification impossible');

    await c.query('DELETE FROM consultation_items WHERE consultation_id = $1', [consultationId]);

    for (const it of items) {
      const qty = Number(it.quantity ?? 1);
      if (!Number.isInteger(qty) || qty <= 0) throw bad('Quantité invalide');
      const itemId = toId(it.id);

      if (it.type === 'MEDICAMENT') {
        const m = await c.query(
          'SELECT unit_price FROM medications WHERE id = $1 AND deleted_at IS NULL', [itemId]
        );
        if (!m.rows[0]) throw bad(`Médicament ${itemId} introuvable`);
        await c.query(
          `INSERT INTO consultation_items
             (consultation_id, item_type, medication_id, quantity, unit_price, instructions)
           VALUES ($1,'MEDICAMENT',$2,$3,$4,$5)`,
          [consultationId, itemId, qty, m.rows[0].unit_price, it.instructions || null]
        );
      } else if (it.type === 'SOIN') {
        const a = await c.query(
          `SELECT unit_price FROM care_acts
           WHERE id = $1 AND deleted_at IS NULL AND (service_id IS NULL OR service_id = $2)`,
          [itemId, visit.service_id]
        );
        if (!a.rows[0]) throw bad(`Soin ${itemId} introuvable pour ce service`);
        await c.query(
          `INSERT INTO consultation_items
             (consultation_id, item_type, care_act_id, quantity, unit_price, instructions)
           VALUES ($1,'SOIN',$2,$3,$4,$5)`,
          [consultationId, itemId, qty, a.rows[0].unit_price, it.instructions || null]
        );
      } else {
        throw bad('type doit être MEDICAMENT ou SOIN');
      }
    }

    await c.query(
      'UPDATE visits SET status = $1, updated_at = now() WHERE id = $2',
      [send_to_pharmacy === false ? 'EN_CONSULTATION' : 'A_LA_PHARMACIE', visitId]
    );
    return consultationId;
  });

  res.json(await loadConsultation(visitId));
});

export default router;
