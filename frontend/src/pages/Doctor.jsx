import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getUser } from '../api.js';
import './Visits.css';

const STATUS = {
  EN_ATTENTE: ['En attente', 'wait'],
  EN_CONSULTATION: ['En consultation', 'progress'],
  A_LA_PHARMACIE: ['À la pharmacie', 'pharmacy'],
  CLOTUREE: ['Terminée', 'done'],
  ANNULEE: ['Annulée', 'cancel'],
};

const today = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-JJ
const time = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export default function Doctor() {
  const navigate = useNavigate();
  const user = getUser();
  const [visits, setVisits] = useState([]);
  const [error, setError] = useState('');

  async function load() {
    try {
      setError('');
      setVisits(await api(`/visits?date=${today()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  const canOpen = (status) => ['EN_ATTENTE', 'EN_CONSULTATION', 'A_LA_PHARMACIE'].includes(status);

  return (
    <div>
      <header className="topbar">
        <strong>Dr {user?.full_name}</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        {error && <div className="error">{error}</div>}

        <section className="card visit-section table-card">
          <div className="page-actions">
            <h2>Patients du jour dans mon service</h2>
            <button className="secondary small" onClick={load}>
              Actualiser
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Heure</th>
                <th>Patient</th>
                <th>Symptômes</th>
                <th>Temp.</th>
                <th>Poids</th>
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
                      <div className="muted">{v.patient_number}</div>
                    </td>
                    <td className="wrap">{v.symptoms}</td>
                    <td>{v.temperature ? `${v.temperature} °C` : ''}</td>
                    <td>{v.weight_kg ? `${v.weight_kg} kg` : ''}</td>
                    <td>
                      <span className={`badge ${cls}`}>{label}</span>
                    </td>
                    <td>
                      {canOpen(v.status) && (
                        <button className="small" onClick={() => navigate(`/consultation/${v.id}`)}>
                          Consulter
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {visits.length === 0 && (
                <tr>
                  <td colSpan="7" className="muted center">
                    Aucun patient pour le moment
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
