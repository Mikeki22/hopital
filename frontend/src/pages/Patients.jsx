import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import PatientForm from '../components/PatientForm.jsx';

const formatDate = (d) => (d ? d.split('-').reverse().join('/') : '');

export default function Patients() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [patients, setPatients] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null, 'new' ou l'id du patient

  async function load(search) {
    try {
      setError('');
      setPatients(await api(`/patients?q=${encodeURIComponent(search)}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load('');
  }, []);

  function handleSearch(e) {
    e.preventDefault();
    load(q);
  }

  async function handleDelete(p) {
    if (!window.confirm(`Supprimer le patient ${p.last_name} ${p.first_name} ?`)) return;
    try {
      await api(`/patients/${p.id}`, { method: 'DELETE' });
      load(q);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <header className="topbar">
        <strong>Patients</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        <div className="page-actions">
          <form className="search-form" onSubmit={handleSearch}>
            <input
              placeholder="Nom, prénom, téléphone ou n° patient"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button type="submit">Rechercher</button>
          </form>
          <button onClick={() => setEditing('new')}>+ Nouveau patient</button>
        </div>

        {error && <div className="error">{error}</div>}

        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>N°</th>
                <th>Nom</th>
                <th>Prénom</th>
                <th>Naissance</th>
                <th>Sexe</th>
                <th>Téléphone</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td>{p.patient_number}</td>
                  <td>{p.last_name}</td>
                  <td>{p.first_name}</td>
                  <td>{formatDate(p.birth_date)}</td>
                  <td>{p.sex === 'M' ? 'Homme' : p.sex === 'F' ? 'Femme' : ''}</td>
                  <td>{p.phone}</td>
                  <td className="actions">
                    <button className="secondary small" onClick={() => setEditing(p.id)}>
                      Modifier
                    </button>
                    <button className="danger small" onClick={() => handleDelete(p)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
              {patients.length === 0 && (
                <tr>
                  <td colSpan="7" className="muted center">
                    Aucun patient trouvé
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>

      {editing !== null && (
        <PatientForm
          patientId={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load(q);
          }}
        />
      )}
    </div>
  );
}
