import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import './Admin.css';


const makeCode = (name) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

export default function Services() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  async function load() {
    try {
      setError('');
      setServices(await api('/services'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function add(e) {
    e.preventDefault();
    try {
      await api('/services', { method: 'POST', body: { name: name.trim(), code: makeCode(name) } });
      setName('');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function rename(s) {
    const newName = window.prompt('Nouveau nom du service', s.name);
    if (!newName || newName.trim() === s.name) return;
    try {
      await api(`/services/${s.id}`, { method: 'PUT', body: { name: newName.trim() } });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggle(s) {
    try {
      await api(`/services/${s.id}`, { method: 'PUT', body: { is_active: !s.is_active } });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <header className="topbar">
        <strong>Services</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        {error && <div className="error">{error}</div>}

        <form className="add-service" onSubmit={add}>
          <input
            placeholder="Nom du nouveau service (ex : Cardiologie)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <button type="submit">+ Ajouter</button>
        </form>

        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Code</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td className="muted">{s.code}</td>
                  <td>
                    <span className={`pill ${s.is_active ? 'on' : 'off'}`}>
                      {s.is_active ? 'Actif' : 'Désactivé'}
                    </span>
                  </td>
                  <td className="actions">
                    <button className="secondary small" onClick={() => rename(s)}>
                      Renommer
                    </button>
                    <button
                      className={`small ${s.is_active ? 'danger' : ''}`}
                      onClick={() => toggle(s)}
                    >
                      {s.is_active ? 'Désactiver' : 'Réactiver'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">
          Un service désactivé n'apparaît plus à l'accueil, mais l'historique des visites est conservé.
        </p>
      </main>
    </div>
  );
}
