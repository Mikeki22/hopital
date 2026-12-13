import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import './Visits.css';

const STATUS = {
  EN_ATTENTE: ['En attente', 'wait'],
  EN_CONSULTATION: ['En consultation', 'progress'],
  A_LA_PHARMACIE: ['À la pharmacie', 'pharmacy'],
  CLOTUREE: ['Terminée', 'done'],
  ANNULEE: ['Annulée', 'cancel'],
};

const today = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-JJ

const EMPTY_FORM = {
  temperature: '',
  weight_kg: '',
  blood_pressure: '',
  heart_rate: '',
  service_id: '',
  symptoms: '',
};

export default function Visits() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [visits, setVisits] = useState([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null); 
  const [patient, setPatient] = useState(null); 
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadVisits() {
    try {
      setVisits(await api(`/visits?date=${today()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    api('/services')
      .then((s) => setServices(s.filter((x) => x.is_active)))
      .catch((err) => setError(err.message));
    loadVisits();
  }, []);

  async function searchPatients(e) {
    e.preventDefault();
    setError('');
    try {
      setResults(await api(`/patients?q=${encodeURIComponent(q)}`));
    } catch (err) {
      setError(err.message);
    }
  }

  async function choosePatient(id) {
    try {
      setPatient(await api(`/patients/${id}`));
      setResults(null);
      setMessage('');
    } catch (err) {
      setError(err.message);
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await api('/visits', {
        method: 'POST',
        body: {
          patient_id: patient.id,
          service_id: Number(form.service_id),
          temperature: form.temperature || null,
          weight_kg: form.weight_kg || null,
          blood_pressure: form.blood_pressure || null,
          heart_rate: form.heart_rate || null,
          symptoms: form.symptoms,
        },
      });
      setMessage(`Visite enregistrée pour ${patient.last_name} ${patient.first_name}`);
      setPatient(null);
      setForm(EMPTY_FORM);
      setQ('');
      loadVisits();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function cancelVisit(v) {
    if (!window.confirm(`Annuler la visite de ${v.last_name} ${v.first_name} ?`)) return;
    try {
      await api(`/visits/${v.id}`, { method: 'DELETE' });
      loadVisits();
    } catch (err) {
      setError(err.message);
    }
  }

  const time = (d) =>
    new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div>
      <header className="topbar">
        <strong>Accueil · Nouvelle visite</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        {message && <div className="success">{message}</div>}
        {error && <div className="error">{error}</div>}

        <section className="card visit-section">
          <h2>1. Retrouver le patient</h2>

          {!patient && (
            <>
              <form className="search-form" onSubmit={searchPatients}>
                <input
                  placeholder="Nom, prénom, téléphone ou n° patient"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
                <button type="submit">Rechercher</button>
              </form>

              {results && (
                <div className="patient-results">
                  {results.map((p) => (
                    <div className="patient-result" key={p.id}>
                      <span>
                        <strong>
                          {p.last_name} {p.first_name}
                        </strong>{' '}
                        · {p.patient_number} {p.phone ? `· ${p.phone}` : ''}
                      </span>
                      <button className="small" onClick={() => choosePatient(p.id)}>
                        Choisir
                      </button>
                    </div>
                  ))}
                  {results.length === 0 && (
                    <div className="patient-result">
                      <span className="muted">Patient introuvable.</span>
                      <button className="small" onClick={() => navigate('/patients')}>
                        + Créer le patient
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {patient && (
            <>
              <div className="selected-patient">
                <span>
                  <strong>
                    {patient.last_name} {patient.first_name}
                  </strong>{' '}
                  · {patient.patient_number}
                </span>
                <button className="link-button" onClick={() => setPatient(null)}>
                  Changer de patient
                </button>
              </div>

              {patient.allergies.length > 0 && (
                <div className="alert-warning">
                  ⚠ Allergies :{' '}
                  {patient.allergies
                    .map((a) => (a.severity ? `${a.allergen} (${a.severity.toLowerCase()})` : a.allergen))
                    .join(', ')}
                </div>
              )}
              {patient.antecedents.length > 0 && (
                <div className="info-box">
                  Antécédents : {patient.antecedents.map((a) => a.description).join(' · ')}
                </div>
              )}
            </>
          )}
        </section>

        {patient && (
          <section className="card visit-section">
            <h2>2. Constantes et orientation</h2>
            <form onSubmit={handleSubmit}>
              <div className="vitals-grid">
                <div>
                  <label>Température (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.temperature}
                    onChange={set('temperature')}
                  />
                </div>
                <div>
                  <label>Poids (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.weight_kg}
                    onChange={set('weight_kg')}
                  />
                </div>
                <div>
                  <label>Tension</label>
                  <input
                    placeholder="120/80"
                    value={form.blood_pressure}
                    onChange={set('blood_pressure')}
                  />
                </div>
                <div>
                  <label>Pouls (bpm)</label>
                  <input
                    type="number"
                    value={form.heart_rate}
                    onChange={set('heart_rate')}
                  />
                </div>
              </div>

              <label>Symptômes / motif de la venue *</label>
              <textarea rows="3" value={form.symptoms} onChange={set('symptoms')} required />

              <label>Service d'orientation *</label>
              <select value={form.service_id} onChange={set('service_id')} required>
                <option value="">Choisir un service</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <div className="modal-actions">
                <button type="submit" disabled={saving}>
                  {saving ? 'Enregistrement...' : 'Enregistrer la visite'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="card visit-section table-card">
          <h2>Visites d'aujourd'hui</h2>
          <table>
            <thead>
              <tr>
                <th>Heure</th>
                <th>Patient</th>
                <th>Service</th>
                <th>Symptômes</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visits.map((v) => {
                const [label, cls] = STATUS[v.status] || [v.status, ''];
                return (
                  <tr key={v.id}>
                    <td>{time(v.arrived_at)}</td>
                    <td>
                      {v.last_name} {v.first_name}
                    </td>
                    <td>{v.service}</td>
                    <td className="wrap">{v.symptoms}</td>
                    <td>
                      <span className={`badge ${cls}`}>{label}</span>
                    </td>
                    <td>
                      {v.status === 'EN_ATTENTE' && (
                        <button className="danger small" onClick={() => cancelVisit(v)}>
                          Annuler
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {visits.length === 0 && (
                <tr>
                  <td colSpan="6" className="muted center">
                    Aucune visite aujourd'hui
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
