import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import './Admin.css';

const ROLES = {
  ADMIN: 'Administrateur',
  ACCUEIL: 'Accueil',
  MEDECIN: 'Médecin',
  PHARMACIEN: 'Pharmacien',
};

const EMPTY = {
  username: '',
  full_name: '',
  email: '',
  phone: '',
  role: 'ACCUEIL',
  service_id: '',
  password: '',
  is_active: true,
};

export default function Users() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [services, setServices] = useState([]);
  const [editing, setEditing] = useState(null); // null, 'new' ou l'utilisateur modifié
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setError('');
      setUsers(await api('/users'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    api('/services')
      .then((s) => setServices(s.filter((x) => x.is_active)))
      .catch((err) => setError(err.message));
  }, []);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function openNew() {
    setForm(EMPTY);
    setFormError('');
    setEditing('new');
  }

  function openEdit(u) {
    setForm({
      username: u.username,
      full_name: u.full_name,
      email: u.email || '',
      phone: u.phone || '',
      role: u.role,
      service_id: u.service_id || '',
      password: '',
      is_active: u.is_active,
    });
    setFormError('');
    setEditing(u);
  }

  async function save(e) {
    e.preventDefault();
    setFormError('');
    if (form.role === 'MEDECIN' && !form.service_id) {
      return setFormError('Choisis un service pour un médecin');
    }
    setSaving(true);
    try {
      const body = {
        full_name: form.full_name,
        email: form.email || null,
        phone: form.phone || null,
        role: form.role,
        service_id: form.role === 'MEDECIN' ? Number(form.service_id) : null,
      };
      if (editing === 'new') {
        await api('/users', {
          method: 'POST',
          body: { ...body, username: form.username, password: form.password },
        });
      } else {
        const b = { ...body, is_active: form.is_active };
        if (form.password) b.password = form.password;
        await api(`/users/${editing.id}`, { method: 'PUT', body: b });
      }
      setEditing(null);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(u) {
    if (!window.confirm(`Supprimer le compte « ${u.username} » ?`)) return;
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <header className="topbar">
        <strong>Utilisateurs</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        <div className="page-actions">
          <span className="muted">Les comptes qui peuvent se connecter au système</span>
          <button onClick={openNew}>+ Nouvel utilisateur</button>
        </div>

        {error && <div className="error">{error}</div>}

        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Identifiant</th>
                <th>Nom</th>
                <th>Rôle</th>
                <th>Service</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.full_name}</td>
                  <td>{ROLES[u.role] || u.role}</td>
                  <td>{u.service || ''}</td>
                  <td>
                    <span className={`pill ${u.is_active ? 'on' : 'off'}`}>
                      {u.is_active ? 'Actif' : 'Désactivé'}
                    </span>
                  </td>
                  <td className="actions">
                    <button className="secondary small" onClick={() => openEdit(u)}>
                      Modifier
                    </button>
                    <button className="danger small" onClick={() => remove(u)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {editing !== null && (
        <div className="modal-backdrop">
          <div className="card modal">
            <h2>{editing === 'new' ? 'Nouvel utilisateur' : 'Modifier le compte'}</h2>
            <form onSubmit={save}>
              <div className="form-grid">
                <div>
                  <label>Identifiant *</label>
                  <input
                    value={form.username}
                    onChange={set('username')}
                    disabled={editing !== 'new'}
                    required
                  />
                </div>
                <div>
                  <label>Nom complet *</label>
                  <input value={form.full_name} onChange={set('full_name')} required />
                </div>
                <div>
                  <label>Rôle *</label>
                  <select value={form.role} onChange={set('role')}>
                    {Object.entries(ROLES).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                {form.role === 'MEDECIN' && (
                  <div>
                    <label>Service *</label>
                    <select value={form.service_id} onChange={set('service_id')}>
                      <option value="">Choisir un service</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label>Email</label>
                  <input type="email" value={form.email} onChange={set('email')} />
                </div>
                <div>
                  <label>Téléphone</label>
                  <input value={form.phone} onChange={set('phone')} />
                </div>
                <div className="full">
                  <label>
                    {editing === 'new' ? 'Mot de passe * (8 caractères minimum)' : 'Nouveau mot de passe'}
                  </label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={set('password')}
                    required={editing === 'new'}
                    minLength={8}
                    autoComplete="new-password"
                  />
                  {editing !== 'new' && (
                    <div className="hint">Laisse vide pour garder le mot de passe actuel.</div>
                  )}
                </div>
              </div>

              {editing !== 'new' && (
                <div className="checkbox-row">
                  <input
                    id="active"
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                  <label htmlFor="active">Compte actif (décocher pour bloquer la connexion)</label>
                </div>
              )}

              {formError && <div className="error">{formError}</div>}

              <div className="modal-actions">
                <button type="button" className="secondary" onClick={() => setEditing(null)}>
                  Annuler
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
