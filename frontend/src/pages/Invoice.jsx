import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import './Invoice.css';

const money = (n) => Number(n).toFixed(2);
const METHODS = { ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile money', CARTE: 'Carte' };

export default function Invoice() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [inv, setInv] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/pharmacy/invoices/${id}`)
      .then(setInv)
      .catch((err) => setError(err.message));
  }, [id]);

  return (
    <div>
      <header className="topbar no-print">
        <strong>Facture</strong>
        <button className="secondary" onClick={() => navigate('/pharmacy')}>
          ← Retour à la pharmacie
        </button>
      </header>

      <main className="content">
        {error && <div className="error no-print">{error}</div>}
        {!inv && !error && <p>Chargement...</p>}

        {inv && (
          <>
            <div className="invoice-buttons no-print">
              <button onClick={() => window.print()}>🖨 Imprimer</button>
            </div>

            <div className="card invoice">
              <div className="invoice-head">
                <h1>Centre hospitalier</h1>
                <div className="invoice-meta">
                  <strong>Facture {inv.invoice_number}</strong>
                  <div>{new Date(inv.issued_at).toLocaleString('fr-FR')}</div>
                </div>
              </div>

              <div className="invoice-info">
                <div>
                  <strong>Patient :</strong> {inv.last_name} {inv.first_name}
                </div>
                <div>
                  <strong>N° patient :</strong> {inv.patient_number}
                </div>
                <div>
                  <strong>Service :</strong> {inv.service}
                </div>
                <div>
                  <strong>Médecin :</strong> {inv.doctor || '—'}
                </div>
              </div>

              <table>
                <thead>
                  <tr>
                    <th>Désignation</th>
                    <th className="num">Qté</th>
                    <th className="num">Prix unit.</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.lines.map((l, i) => (
                    <tr key={i}>
                      <td>{l.label}</td>
                      <td className="num">{l.quantity}</td>
                      <td className="num">{money(l.unit_price)}</td>
                      <td className="num">{money(l.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="invoice-total">
                Total payé : {money(inv.total_amount)} {inv.currency}
              </div>

              <div className="invoice-foot">
                <span>Mode de paiement : {METHODS[inv.payment_method] || inv.payment_method}</span>
                <span>Encaissé par : {inv.issued_by_name}</span>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
