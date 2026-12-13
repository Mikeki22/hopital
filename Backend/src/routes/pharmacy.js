import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { bad, notFound, toId, withTransaction } from '../utils.js';

const router = Router();
router.use(authenticate, requireRole('PHARMACIEN', 'ADMIN'));

// File d'attente : patients qui ont vu le médecin et passent payer / récupérer
router.get('/queue', async (req, res) => {
  const r = await pool.query(
    `SELECT v.id AS visit_id, v.arrived_at, s.name AS service,
            p.patient_number, p.last_name, p.first_name,
            COALESCE(SUM(ci.quantity * ci.unit_price), 0) AS total
     FROM visits v
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = v.service_id
     LEFT JOIN consultations co ON co.visit_id = v.id
     LEFT JOIN consultation_items ci ON ci.consultation_id = co.id
     WHERE v.status = 'A_LA_PHARMACIE'
     GROUP BY v.id, p.id, s.id
     ORDER BY v.arrived_at`
  );
  res.json(r.rows);
});

// Détail à délivrer pour une visite
router.get('/visits/:visitId', async (req, res) => {
  const visitId = toId(req.params.visitId);
  const v = await pool.query(
    `SELECT v.id, v.status, v.symptoms, s.name AS service,
            p.patient_number, p.last_name, p.first_name,
            co.diagnosis, co.id AS consultation_id, u.full_name AS doctor
     FROM visits v
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = v.service_id
     LEFT JOIN consultations co ON co.visit_id = v.id
     LEFT JOIN users u ON u.id = co.doctor_id
     WHERE v.id = $1`,
    [visitId]
  );
  if (!v.rows[0]) throw notFound('Visite introuvable');

  const items = await pool.query(
    `SELECT ci.id, ci.item_type, ci.quantity, ci.unit_price, ci.instructions, ci.dispensed,
            COALESCE(m.name, a.name) AS name, m.dosage, m.stock_qty,
            (ci.quantity * ci.unit_price) AS line_total
     FROM consultation_items ci
     LEFT JOIN medications m ON m.id = ci.medication_id
     LEFT JOIN care_acts a ON a.id = ci.care_act_id
     WHERE ci.consultation_id = $1 ORDER BY ci.id`,
    [v.rows[0].consultation_id]
  );
  const total = items.rows.reduce((s, i) => s + Math.round(Number(i.line_total) * 100), 0) / 100;
  res.json({ ...v.rows[0], items: items.rows, total });
});

// Paiement physique reçu : délivre les produits, décrémente le stock, crée la facture, clôture la visite
// Body : { method: "ESPECES" | "MOBILE_MONEY" | "CARTE" }
router.post('/visits/:visitId/pay', async (req, res) => {
  const visitId = toId(req.params.visitId);
  const method = req.body.method || 'ESPECES';

  const result = await withTransaction(async (c) => {
    const v = await c.query('SELECT id, status FROM visits WHERE id = $1 FOR UPDATE', [visitId]);
    if (!v.rows[0]) throw notFound('Visite introuvable');
    if (v.rows[0].status !== 'A_LA_PHARMACIE') {
      throw bad("Cette visite n'est pas en attente à la pharmacie");
    }

    const items = await c.query(
      `SELECT ci.id, ci.item_type, ci.medication_id, ci.quantity, ci.unit_price,
              m.name AS med_name, m.dosage, a.name AS care_name
       FROM consultation_items ci
       JOIN consultations co ON co.id = ci.consultation_id
       LEFT JOIN medications m ON m.id = ci.medication_id
       LEFT JOIN care_acts a ON a.id = ci.care_act_id
       WHERE co.visit_id = $1 ORDER BY ci.id`,
      [visitId]
    );
    if (items.rows.length === 0) throw bad('Aucun médicament ni soin à facturer');

    let totalCents = 0;
    const lines = [];
    for (const it of items.rows) {
      const lineCents = Math.round(Number(it.unit_price) * 100) * it.quantity;
      totalCents += lineCents;

      if (it.item_type === 'MEDICAMENT') {
        const s = await c.query(
          `UPDATE medications SET stock_qty = stock_qty - $1
           WHERE id = $2 AND stock_qty >= $1 RETURNING id`,
          [it.quantity, it.medication_id]
        );
        if (!s.rows[0]) throw bad(`Stock insuffisant : ${it.med_name}`);
      }
      await c.query(
        'UPDATE consultation_items SET dispensed = TRUE, dispensed_by = $1, dispensed_at = now() WHERE id = $2',
        [req.user.id, it.id]
      );
      const label = it.item_type === 'MEDICAMENT'
        ? [it.med_name, it.dosage].filter(Boolean).join(' ')
        : it.care_name;
      lines.push({ label, quantity: it.quantity, unit_price: it.unit_price, line_total: lineCents / 100 });
    }
    const total = totalCents / 100;

    const inv = await c.query(
      `INSERT INTO invoices (invoice_number, visit_id, total_amount, status, issued_by)
       VALUES ($1, $2, $3, 'PAYEE', $4) RETURNING id`,
      ['T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), visitId, total, req.user.id]
    );
    const invoiceId = inv.rows[0].id;
    const number = `F-${new Date().getFullYear()}-${String(invoiceId).padStart(6, '0')}`;
    await c.query('UPDATE invoices SET invoice_number = $1 WHERE id = $2', [number, invoiceId]);

    for (const l of lines) {
      await c.query(
        `INSERT INTO invoice_lines (invoice_id, label, quantity, unit_price, line_total)
         VALUES ($1,$2,$3,$4,$5)`,
        [invoiceId, l.label, l.quantity, l.unit_price, l.line_total]
      );
    }
    await c.query(
      'INSERT INTO payments (invoice_id, amount, method, received_by) VALUES ($1,$2,$3,$4)',
      [invoiceId, total, method, req.user.id]
    );
    await c.query("UPDATE visits SET status = 'CLOTUREE', updated_at = now() WHERE id = $1", [visitId]);

    return { invoice_id: invoiceId, invoice_number: number, total };
  });

  res.status(201).json(result);
});

// Historique des factures
router.get('/invoices', async (req, res) => {
  const date = req.query.date || null;
  const r = await pool.query(
    `SELECT i.id, i.invoice_number, i.total_amount, i.currency, i.status, i.issued_at,
            p.patient_number, p.last_name, p.first_name
     FROM invoices i
     JOIN visits v ON v.id = i.visit_id
     JOIN patients p ON p.id = v.patient_id
     WHERE ($1::date IS NULL OR i.issued_at::date = $1::date)
     ORDER BY i.issued_at DESC LIMIT 200`,
    [date]
  );
  res.json(r.rows);
});

// Facture complète, prête à imprimer côté React
router.get('/invoices/:id', async (req, res) => {
  const id = toId(req.params.id);
  const i = await pool.query(
    `SELECT i.id, i.invoice_number, i.total_amount, i.currency, i.status, i.issued_at,
            p.patient_number, p.last_name, p.first_name,
            s.name AS service, co.diagnosis, doc.full_name AS doctor,
            cashier.full_name AS issued_by_name,
            pay.method AS payment_method, pay.paid_at
     FROM invoices i
     JOIN visits v ON v.id = i.visit_id
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = v.service_id
     LEFT JOIN consultations co ON co.visit_id = v.id
     LEFT JOIN users doc ON doc.id = co.doctor_id
     LEFT JOIN users cashier ON cashier.id = i.issued_by
     LEFT JOIN payments pay ON pay.invoice_id = i.id
     WHERE i.id = $1`,
    [id]
  );
  if (!i.rows[0]) throw notFound('Facture introuvable');
  const lines = await pool.query(
    'SELECT label, quantity, unit_price, line_total FROM invoice_lines WHERE invoice_id = $1 ORDER BY id',
    [id]
  );
  res.json({ ...i.rows[0], lines: lines.rows });
});

export default router;
