import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import './Visits.css';
import './Consultation.css';

const money = (n) => Number(n).toFixed(2);

export default function Consultation() {
  const { visitId } = useParams();
  const navigate = useNavigate();

  const [visit, setVisit] = useState(null);
  const [medications, setMedications] = useState([]);
  const [careActs, setCareActs] = useState([]);
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([]);
  const [newItem, setNewItem] = useState({ type: 'MEDICAMENT', id: '', quantity: 1, instructions: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const [v, meds, acts, consultation] = await Promise.all([
          api(`/visits/${visitId}`),
          api('/catalog/medications'),
          api('/catalog/care-acts'),
          api(`/consultations/visit/${visitId}`),
        ]);

        
        if (v.status === 'EN_ATTENTE') {
          await api(`/visits/${visitId}/start`, { method: 'PATCH' });
          v.status = 'EN_CONSULTATION';
        }

        setVisit(v);
        setMedications(meds);
        setCareActs(acts);

      
        if (consultation) {
          setDiagnosis(consultation.diagnosis || '');
          setNotes(consultation.notes || '');
          setItems(
            consultation.items.map((it) => ({
              type: it.item_type,
              id: it.medication_id || it.care_act_id,
              name: it.name,
              quantity: it.quantity,
              instructions: it.instructions || '',
              unit_price: it.unit_price,
            }))
          );
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [visitId]);

  const setNew = (key) => (e) => setNewItem({ ...newItem, [key]: e.target.value });

  function addItem() {
    setError('');
    const list = newItem.type === 'MEDICAMENT' ? medications : careActs;
    const found = list.find((x) => String(x.id) === String(newItem.id));
    if (!found) return setError('Choisis un élément dans la liste');
    const qty = Number(newItem.quantity);
    if (!Number.isInteger(qty) || qty <= 0) return setError('Quantité invalide');

   
    if (newItem.type === 'MEDICAMENT') {
      const hit = visit.allergies.find((a) => {
        const allergen = a.allergen.toLowerCase();
        const name = found.name.toLowerCase();
        return name.includes(allergen) || allergen.includes(name);
      });
      if (
        hit &&
        !window.confirm(
          `⚠ Le patient est allergique à « ${hit.allergen} ». Ajouter quand même ${found.name} ?`
        )
      ) {
        return;
      }
    }

    setItems([
      ...items,
      {
        type: newItem.type,
        id: found.id,
        name: found.name + (found.dosage ? ` ${found.dosage}` : ''),
        quantity: qty,
        instructions: newItem.instructions,
        unit_price: found.unit_price,
      },
    ]);
    setNewItem({ ...newItem, id: '', quantity: 1, instructions: '' });
  }

  const removeItem = (i) => setItems(items.filter((_, idx) => idx !== i));

  const total =
    items.reduce((s, i) => s + Math.round(Number(i.unit_price) * 100) * i.quantity, 0) / 100;

  
  async function save(send) {
    setError('');
    setSaving(true);
    try {
      await api(`/consultations/visit/${visitId}`, {
        method: 'PUT',
        body: {
          diagnosis,
          notes,
          send_to_pharmacy: send,
          items: items.map((i) => ({
            type: i.type,
            id: i.id,
            quantity: Number(i.quantity),
            instructions: i.instructions || null,
          })),
        },
      });
      navigate('/doctor');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  if (loading) return <div className="content">Chargement...</div>;

  if (!visit) {
    return (
      <div className="content">
        <div className="error">{error || 'Visite introuvable'}</div>
        <button onClick={() => navigate('/doctor')}>← Retour</button>
      </div>
    );
  }

  const age = visit.birth_date
    ? Math.floor((Date.now() - new Date(visit.birth_date)) / 31557600000)
    : null;
  const closed = ['CLOTUREE', 'ANNULEE'].includes(visit.status);
  const list = newItem.type === 'MEDICAMENT' ? medications : careActs;

  return (
    <div>
      <header className="topbar">
        <strong>Consultation</strong>
        <button className="secondary" onClick={() => navigate('/doctor')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        {error && <div className="error">{error}</div>}

        <section className="card visit-section">
          <div className="patient-head">
            <h2>
              {visit.last_name} {visit.first_name}
            </h2>
            <span className="muted">
              {visit.patient_number}
              {age !== null ? ` · ${age} ans` : ''}
              {visit.sex ? ` · ${visit.sex === 'M' ? 'Homme' : 'Femme'}` : ''}
              {visit.blood_group ? ` · ${visit.blood_group}` : ''}
            </span>
          </div>

          <div className="vitals-summary">
            {visit.temperature && <span>🌡 {visit.temperature} °C</span>}
            {visit.weight_kg && <span>⚖ {visit.weight_kg} kg</span>}
            {visit.blood_pressure && <span>Tension {visit.blood_pressure}</span>}
            {visit.heart_rate && <span>Pouls {visit.heart_rate}</span>}
          </div>

          <p>
            <strong>Motif :</strong> {visit.symptoms}
          </p>

          {visit.allergies.length > 0 && (
            <div className="alert-warning">
              ⚠ Allergies :{' '}
              {visit.allergies
                .map((a) => (a.reaction ? `${a.allergen} (${a.reaction})` : a.allergen))
                .join(', ')}
            </div>
          )}
          {visit.antecedents.length > 0 && (
            <div className="info-box">
              Antécédents : {visit.antecedents.map((a) => a.description).join(' · ')}
            </div>
          )}
        </section>

        {closed ? (
          <div className="info-box">Cette visite est terminée, elle ne peut plus être modifiée.</div>
        ) : (
          <>
            <section className="card visit-section">
              <h2>Diagnostic</h2>
              <label>Diagnostic</label>
              <textarea rows="3" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
              <label>Notes du médecin</label>
              <textarea rows="3" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </section>

            <section className="card visit-section">
              <h2>Médicaments et soins</h2>

              <div className="add-item">
                <div>
                  <label>Type</label>
                  <select
                    value={newItem.type}
                    onChange={(e) => setNewItem({ ...newItem, type: e.target.value, id: '' })}
                  >
                    <option value="MEDICAMENT">Médicament</option>
                    <option value="SOIN">Soin</option>
                  </select>
                </div>
                <div>
                  <label>Élément</label>
                  <select value={newItem.id} onChange={setNew('id')}>
                    <option value="">Choisir...</option>
                    {list.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                        {x.dosage ? ` ${x.dosage}` : ''} — {money(x.unit_price)} $
                        {newItem.type === 'MEDICAMENT' ? ` (stock ${x.stock_qty})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Qté</label>
                  <input type="number" min="1" value={newItem.quantity} onChange={setNew('quantity')} />
                </div>
                <div>
                  <label>Posologie / remarque</label>
                  <input
                    placeholder="ex : 1 comprimé 3 fois par jour"
                    value={newItem.instructions}
                    onChange={setNew('instructions')}
                  />
                </div>
                <button type="button" onClick={addItem}>
                  Ajouter
                </button>
              </div>

              <div className="table-card">
                <table>
                  <thead>
                    <tr>
                      <th>Élément</th>
                      <th>Qté</th>
                      <th>Posologie</th>
                      <th>Prix</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, i) => (
                      <tr key={`${it.type}-${it.id}-${i}`}>
                        <td>
                          {it.name}
                          <div className="muted">{it.type === 'SOIN' ? 'Soin' : 'Médicament'}</div>
                        </td>
                        <td>{it.quantity}</td>
                        <td className="wrap">{it.instructions}</td>
                        <td>{money(it.quantity * it.unit_price)} $</td>
                        <td>
                          <button className="danger small" onClick={() => removeItem(i)}>
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                    {items.length === 0 && (
                      <tr>
                        <td colSpan="5" className="muted center">
                          Rien d'ajouté pour le moment
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="total-row">Total estimé : {money(total)} $</div>
            </section>

            <div className="consult-actions">
              <button className="secondary" disabled={saving} onClick={() => save(false)}>
                Enregistrer (brouillon)
              </button>
              <button disabled={saving} onClick={() => save(true)}>
                {saving ? 'Envoi...' : 'Envoyer à la pharmacie'}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
