import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import './Visits.css';
import './Consultation.css';
import './Pharmacy.css';

const money = (n) => Number(n).toFixed(2);
const time = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dateTime = (d) =>
  new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

export default function Pharmacy() {
  const navigate = useNavigate();
  const [queue, setQueue] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [detail, setDetail] = useState(null);
  const [method, setMethod] = useState('ESPECES');
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);

  async function loadQueue() {
    try {
      setQueue(await api('/pharmacy/queue'));
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadInvoices() {
    try {
      setInvoices(await api('/pharmacy/invoices'));
    } catch (err) {
      setError(err.message);
    }
  }

  // File d'attente rafraîchie toutes les 30 secondes
  useEffect(() => {
    loadQueue();
    loadInvoices();
    const timer = setInterval(loadQueue, 30000);
    return () => clearInterval(timer);
  }, []);

  async function openVisit(visitId) {
    setError('');
    try {
      setDetail(await api(`/pharmacy/visits/${visitId}`));
    } catch (err) {
      setError(err.message);
    }
  }

  async function pay() {
    if (!window.confirm(`Confirmer la réception de ${money(detail.total)} $ ?`)) return;
    setError('');
    setPaying(true);
    try {
      const res = await api(`/pharmacy/visits/${detail.id}/pay`, {
        method: 'POST',
        body: { method },
      });
      navigate(`/invoice/${res.invoice_id}`);
    } catch (err) {
      setError(err.message);
      setPaying(false);
    }
  }

  const stockProblem =
    detail && detail.items.some((i) => i.item_type === 'MEDICAMENT' && i.quantity > i.stock_qty);

  return (
    <div>
      <header className="topbar">
        <strong>Pharmacie</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        {error && <div className="error">{error}</div>}

        {!detail && (
          <section className="card visit-section table-card">
            <div className="page-actions">
              <h2>Patients à servir</h2>
              <button className="secondary small" onClick={loadQueue}>
                Actualiser
              </button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Heure</th>
                  <th>Patient</th>
                  <th>Service</th>
                  <th>Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {queue.map((q) => (
                  <tr key={q.visit_id}>
                    <td>{time(q.arrived_at)}</td>
                    <td>
                      {q.last_name} {q.first_name}
                      <div className="muted">{q.patient_number}</div>
                    </td>
                    <td>{q.service}</td>
                    <td>{money(q.total)} $</td>
                    <td>
                      <button className="small" onClick={() => openVisit(q.visit_id)}>
                        Ouvrir
                      </button>
                    </td>
                  </tr>
                ))}
                {queue.length === 0 && (
                  <tr>
                    <td colSpan="5" className="muted center">
                      Aucun patient en attente
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}

        {detail && (
          <section className="card visit-section">
            <div className="patient-head">
              <h2>
                {detail.last_name} {detail.first_name}
              </h2>
              <span className="muted">
                {detail.patient_number} · {detail.service}
                {detail.doctor ? ` · Dr ${detail.doctor}` : ''}
              </span>
            </div>
            {detail.diagnosis && (
              <p>
                <strong>Diagnostic :</strong> {detail.diagnosis}
              </p>
            )}

            <div className="table-card">
              <table>
                <thead>
                  <tr>
                    <th>Élément</th>
                    <th>Qté</th>
                    <th>Posologie</th>
                    <th>Prix unit.</th>
                    <th>Total</th>
                    <th>Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it) => {
                    const lack = it.item_type === 'MEDICAMENT' && it.quantity > it.stock_qty;
                    return (
                      <tr key={it.id}>
                        <td>
                          {it.name}
                          {it.dosage ? ` ${it.dosage}` : ''}
                          <div className="muted">
                            {it.item_type === 'SOIN' ? 'Soin' : 'Médicament'}
                          </div>
                        </td>
                        <td>{it.quantity}</td>
                        <td className="wrap">{it.instructions}</td>
                        <td>{money(it.unit_price)} $</td>
                        <td>{money(it.line_total)} $</td>
                        <td className={lack ? 'stock-bad' : ''}>
                          {it.item_type === 'MEDICAMENT' ? it.stock_qty : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {stockProblem && (
              <div className="alert-warning">
                ⚠ Stock insuffisant pour au moins un médicament (en rouge). Réapprovisionne le
                stock avant d'encaisser.
              </div>
            )}

            <div className="pay-box">
              <div>
                <label>Mode de paiement</label>
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="ESPECES">Espèces</option>
                  <option value="MOBILE_MONEY">Mobile money</option>
                  <option value="CARTE">Carte</option>
                </select>
              </div>
              <div className="total">Total : {money(detail.total)} $</div>
            </div>

            <div className="consult-actions">
              <button className="secondary" onClick={() => setDetail(null)}>
                ← Retour à la liste
              </button>
              <button disabled={paying || stockProblem} onClick={pay}>
                {paying ? 'Traitement...' : 'Encaisser et délivrer'}
              </button>
            </div>
          </section>
        )}

        {!detail && (
          <section className="card visit-section table-card">
            <h2>Factures récentes</h2>
            <table>
              <thead>
                <tr>
                  <th>N°</th>
                  <th>Patient</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {invoices.slice(0, 20).map((i) => (
                  <tr key={i.id}>
                    <td>{i.invoice_number}</td>
                    <td>
                      {i.last_name} {i.first_name}
                    </td>
                    <td>{dateTime(i.issued_at)}</td>
                    <td>
                      {money(i.total_amount)} {i.currency}
                    </td>
                    <td>
                      <button className="secondary small" onClick={() => navigate(`/invoice/${i.id}`)}>
                        Voir / Imprimer
                      </button>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan="5" className="muted center">
                      Aucune facture
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  );
}
