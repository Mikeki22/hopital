import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getUser } from '../api.js';
import './Admin.css';

const money = (n) => Number(n).toFixed(2);

const EMPTY_MED = { name: '', form: '', dosage: '', unit_price: '', stock_qty: 0, min_stock: 0 };
const EMPTY_ACT = { name: '', service_id: '', unit_price: '' };

export default function Catalog() {
  const navigate = useNavigate();
  const user = getUser();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState('meds'); // 'meds' ou 'acts'
  const [meds, setMeds] = useState([]);
  const [acts, setActs] = useState([]);
  const [services, setServices] = useState([]);
  const [editing, setEditing] = useState(null); // null ou { kind, id }
  const [f, setF] = useState(EMPTY_MED);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setError('');
      setMeds(await api('/catalog/medications'));
      if (isAdmin) setActs(await api('/catalog/care-acts'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    if (isAdmin) {
      api('/services')
        .then((s) => setServices(s.filter((x) => x.is_active)))
        .catch(() => {});
    }
  }, []);

  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });

  function openNew() {
    setF(tab === 'meds' ? EMPTY_MED : EMPTY_ACT);
    setFormError('');
    setEditing({ kind: tab, id: null });
  }

  function openEdit(item) {
    if (tab === 'meds') {
      setF({
        name: item.name,
        form: item.form || '',
        dosage: item.dosage || '',
        unit_price: item.unit_price,
        stock_qty: item.stock_qty,
        min_stock: item.min_stock,
      });
    } else {
      setF({ name: item.name, service_id: item.service_id || '', unit_price: item.unit_price });
    }
    setFormError('');
    setEditing({ kind: tab, id: item.id });
  }

  async function save(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const isMed = editing.kind === 'meds';
      const base = isMed ? '/catalog/medications' : '/catalog/care-acts';
      const body = isMed
        ? {
            name: f.name,
            form: f.form || null,
            dosage: f.dosage || null,
            unit_price: Number(f.unit_price),
            stock_qty: Number(f.stock_qty),
            min_stock: Number(f.min_stock),
          }
        : {
            name: f.name,
            service_id: f.service_id ? Number(f.service_id) : null,
            unit_price: Number(f.unit_price),
          };
      if (editing.id) await api(`${base}/${editing.id}`, { method: 'PUT', body });
      else await api(base, { method: 'POST', body });
      setEditing(null);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(item) {
    if (!window.confirm(`Supprimer « ${item.name} » ?`)) return;
    try {
      const base = tab === 'meds' ? '/catalog/medications' : '/catalog/care-acts';
      await api(`${base}/${item.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const canEditActs = isAdmin;

  return (
    <div>
      <header className="topbar">
        <strong>{isAdmin ? 'Médicaments et soins' : 'Médicaments (stock)'}</strong>
        <button className="secondary" onClick={() => navigate('/dashboard')}>
          ← Retour
        </button>
      </header>

      <main className="content">
        {isAdmin && (
          <div className="tabs">
            <button className={tab === 'meds' ? 'active' : ''} onClick={() => setTab('meds')}>
              Médicaments
            </button>
            <button className={tab === 'acts' ? 'active' : ''} onClick={() => setTab('acts')}>
              Soins
            </button>
          </div>
        )}

        <div className="page-actions">
          <span className="muted">
            {tab === 'meds'
              ? 'Prix et stock des médicaments'
              : 'Actes et soins facturés (consultation, pansement...)'}
          </span>
          {(tab === 'meds' || canEditActs) && (
            <button onClick={openNew}>{tab === 'meds' ? '+ Nouveau médicament' : '+ Nouveau soin'}</button>
          )}
        </div>

        {error && <div className="error">{error}</div>}

        <div className="card table-card">
          {tab === 'meds' ? (
            <table>
              <thead>
                <tr>
                  <th>Médicament</th>
                  <th>Forme</th>
                  <th>Dosage</th>
                  <th>Prix</th>
                  <th>Stock</th>
                  <th>Seuil</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {meds.map((m) => (
                  <tr key={m.id}>
                    <td>{m.name}</td>
                    <td>{m.form}</td>
                    <td>{m.dosage}</td>
                    <td>{money(m.unit_price)} $</td>
                    <td className={m.stock_qty <= m.min_stock ? 'low' : ''}>{m.stock_qty}</td>
                    <td>{m.min_stock}</td>
                    <td className="actions">
                      <button className="secondary small" onClick={() => openEdit(m)}>
                        Modifier
                      </button>
                      <button className="danger small" onClick={() => remove(m)}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
                {meds.length === 0 && (
                  <tr>
                    <td colSpan="7" className="muted center">
                      Aucun médicament
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Soin</th>
                  <th>Service</th>
                  <th>Prix</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {acts.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td>{a.service || 'Tous les services'}</td>
                    <td>{money(a.unit_price)} $</td>
                    <td className="actions">
                      <button className="secondary small" onClick={() => openEdit(a)}>
                        Modifier
                      </button>
                      <button className="danger small" onClick={() => remove(a)}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
                {acts.length === 0 && (
                  <tr>
                    <td colSpan="4" className="muted center">
                      Aucun soin
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {tab === 'meds' && (
          <p className="hint">Le stock en rouge est au niveau du seuil d'alerte ou en dessous.</p>
        )}
      </main>

      {editing && (
        <div className="modal-backdrop">
          <div className="card modal">
            <h2>
              {editing.id ? 'Modifier' : 'Nouveau'} {editing.kind === 'meds' ? 'médicament' : 'soin'}
            </h2>
            <form onSubmit={save}>
              <div className="form-grid">
                <div className="full">
                  <label>Nom *</label>
                  <input value={f.name} onChange={set('name')} required />
                </div>

                {editing.kind === 'meds' ? (
                  <>
                    <div>
                      <label>Forme</label>
                      <input placeholder="Comprimé, sirop..." value={f.form} onChange={set('form')} />
                    </div>
                    <div>
                      <label>Dosage</label>
                      <input placeholder="500 mg" value={f.dosage} onChange={set('dosage')} />
                    </div>
                    <div>
                      <label>Prix unitaire ($) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={f.unit_price}
                        onChange={set('unit_price')}
                        required
                      />
                    </div>
                    <div>
                      <label>Stock actuel</label>
                      <input type="number" min="0" value={f.stock_qty} onChange={set('stock_qty')} />
                    </div>
                    <div>
                      <label>Seuil d'alerte</label>
                      <input type="number" min="0" value={f.min_stock} onChange={set('min_stock')} />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label>Prix unitaire ($) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={f.unit_price}
                        onChange={set('unit_price')}
                        required
                      />
                    </div>
                    <div>
                      <label>Service</label>
                      <select value={f.service_id} onChange={set('service_id')}>
                        <option value="">Tous les services</option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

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
