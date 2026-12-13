import { useEffect, useState } from 'react';
import { api } from '../api.js';

const EMPTY = {
  last_name: '',
  first_name: '',
  birth_date: '',
  sex: '',
  phone: '',
  address: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  blood_group: '',
};


export default function PatientForm({ patientId, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [allergies, setAllergies] = useState([]);
  const [antecedents, setAntecedents] = useState([]);
  const [removedAllergies, setRemovedAllergies] = useState([]);
  const [removedAntecedents, setRemovedAntecedents] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(patientId));
  const [saving, setSaving] = useState(false);

  
  useEffect(() => {
    if (!patientId) return;
    api(`/patients/${patientId}`)
      .then((p) => {
        const f = {};
        for (const k of Object.keys(EMPTY)) f[k] = p[k] ?? '';
        setForm(f);
        setAllergies(p.allergies);
        setAntecedents(p.antecedents);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [patientId]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  
  const addAllergy = () =>
    setAllergies([...allergies, { allergen: '', reaction: '', severity: '' }]);
  const updateAllergy = (i, key, value) =>
    setAllergies(allergies.map((a, idx) => (idx === i ? { ...a, [key]: value } : a)));
  const removeAllergy = (i) => {
    if (allergies[i].id) setRemovedAllergies([...removedAllergies, allergies[i].id]);
    setAllergies(allergies.filter((_, idx) => idx !== i));
  };

 
  const addAntecedent = () =>
    setAntecedents([...antecedents, { category: 'MEDICAL', description: '' }]);
  const updateAntecedent = (i, key, value) =>
    setAntecedents(antecedents.map((a, idx) => (idx === i ? { ...a, [key]: value } : a)));
  const removeAntecedent = (i) => {
    if (antecedents[i].id) setRemovedAntecedents([...removedAntecedents, antecedents[i].id]);
    setAntecedents(antecedents.filter((_, idx) => idx !== i));
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const body = {};
      for (const [k, v] of Object.entries(form)) body[k] = v === '' ? null : v;

      const newAllergies = allergies.filter((a) => !a.id && a.allergen.trim());
      const newAntecedents = antecedents.filter((a) => !a.id && a.description.trim());

      if (!patientId) {
        await api('/patients', {
          method: 'POST',
          body: { ...body, allergies: newAllergies, antecedents: newAntecedents },
        });
      } else {
        await api(`/patients/${patientId}`, { method: 'PUT', body });
        for (const id of removedAllergies)
          await api(`/patients/${patientId}/allergies/${id}`, { method: 'DELETE' });
        for (const id of removedAntecedents)
          await api(`/patients/${patientId}/antecedents/${id}`, { method: 'DELETE' });
        for (const a of newAllergies)
          await api(`/patients/${patientId}/allergies`, {
            method: 'POST',
            body: { allergen: a.allergen, reaction: a.reaction || null, severity: a.severity || null },
          });
        for (const a of newAntecedents)
          await api(`/patients/${patientId}/antecedents`, {
            method: 'POST',
            body: { category: a.category, description: a.description },
          });
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="card modal">
        <h2>{patientId ? 'Modifier le patient' : 'Nouveau patient'}</h2>

        {loading ? (
          <p className="muted">Chargement...</p>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div>
                <label>Nom *</label>
                <input value={form.last_name} onChange={set('last_name')} required />
              </div>
              <div>
                <label>Prénom *</label>
                <input value={form.first_name} onChange={set('first_name')} required />
              </div>
              <div>
                <label>Date de naissance</label>
                <input type="date" value={form.birth_date} onChange={set('birth_date')} />
              </div>
              <div>
                <label>Sexe</label>
                <select value={form.sex} onChange={set('sex')}>
                  <option value="">—</option>
                  <option value="M">Homme</option>
                  <option value="F">Femme</option>
                </select>
              </div>
              <div>
                <label>Téléphone</label>
                <input value={form.phone} onChange={set('phone')} />
              </div>
              <div>
                <label>Groupe sanguin</label>
                <select value={form.blood_group} onChange={set('blood_group')}>
                  <option value="">—</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="full">
                <label>Adresse</label>
                <input value={form.address} onChange={set('address')} />
              </div>
              <div>
                <label>Contact d'urgence (nom)</label>
                <input
                  value={form.emergency_contact_name}
                  onChange={set('emergency_contact_name')}
                />
              </div>
              <div>
                <label>Contact d'urgence (téléphone)</label>
                <input
                  value={form.emergency_contact_phone}
                  onChange={set('emergency_contact_phone')}
                />
              </div>
            </div>

            <h3>Allergies</h3>
            {allergies.map((a, i) => (
              <div className="row-inline" key={a.id || `new-${i}`}>
                <input
                  placeholder="Allergène (ex : pénicilline)"
                  value={a.allergen}
                  onChange={(e) => updateAllergy(i, 'allergen', e.target.value)}
                />
                <input
                  placeholder="Réaction"
                  value={a.reaction || ''}
                  onChange={(e) => updateAllergy(i, 'reaction', e.target.value)}
                />
                <select
                  value={a.severity || ''}
                  onChange={(e) => updateAllergy(i, 'severity', e.target.value)}
                >
                  <option value="">Gravité</option>
                  <option value="LEGERE">Légère</option>
                  <option value="MODEREE">Modérée</option>
                  <option value="SEVERE">Sévère</option>
                </select>
                <button type="button" className="danger small" onClick={() => removeAllergy(i)}>
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="secondary small" onClick={addAllergy}>
              + Ajouter une allergie
            </button>

            <h3>Antécédents</h3>
            {antecedents.map((a, i) => (
              <div className="row-inline" key={a.id || `new-${i}`}>
                <select
                  value={a.category}
                  onChange={(e) => updateAntecedent(i, 'category', e.target.value)}
                >
                  <option value="MEDICAL">Médical</option>
                  <option value="CHIRURGICAL">Chirurgical</option>
                  <option value="FAMILIAL">Familial</option>
                  <option value="GYNECO">Gynéco-obstétrical</option>
                </select>
                <input
                  placeholder="Description"
                  value={a.description}
                  onChange={(e) => updateAntecedent(i, 'description', e.target.value)}
                />
                <button type="button" className="danger small" onClick={() => removeAntecedent(i)}>
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="secondary small" onClick={addAntecedent}>
              + Ajouter un antécédent
            </button>

            {error && <div className="error">{error}</div>}

            <div className="modal-actions">
              <button type="button" className="secondary" onClick={onClose}>
                Annuler
              </button>
              <button type="submit" disabled={saving}>
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        )}
        {loading && error && <div className="error">{error}</div>}
      </div>
    </div>
  );
}
