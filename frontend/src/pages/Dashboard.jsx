import { Link, useNavigate } from 'react-router-dom';
import { getUser, clearSession } from '../api.js';

const ROLE_LABELS = {
  ADMIN: 'Administrateur',
  ACCUEIL: 'Accueil',
  MEDECIN: 'Médecin',
  PHARMACIEN: 'Pharmacie',
};


const MENUS = {
  ADMIN: [
    { label: 'Patients', path: '/patients' },
    { label: 'Nouvelle visite', path: '/visits' },
    { label: 'Pharmacie et factures', path: '/pharmacy' },
    { label: 'Utilisateurs', path: '/users' },
    { label: 'Services', path: '/services' },
    { label: 'Médicaments et soins', path: '/catalog' },
  ],
  ACCUEIL: [
    { label: 'Patients', path: '/patients' },
    { label: 'Nouvelle visite', path: '/visits' },
  ],
  MEDECIN: [{ label: 'Patients de mon service', path: '/doctor' }],
  PHARMACIEN: [
    { label: "File d'attente et factures", path: '/pharmacy' },
    { label: 'Médicaments (stock)', path: '/catalog' },
  ],
};

export default function Dashboard() {
  const navigate = useNavigate();
  const user = getUser();

  function logout() {
    clearSession();
    navigate('/');
  }

  return (
    <div>
      <header className="topbar">
        <strong>Centre hospitalier</strong>
        <div className="topbar-right">
          <span>
            {user?.full_name} · {ROLE_LABELS[user?.role] || user?.role}
          </span>
          <button className="secondary" onClick={logout}>
            Déconnexion
          </button>
        </div>
      </header>

      <main className="content">
        <h2>Bienvenue, {user?.full_name}</h2>
        <div className="grid">
          {(MENUS[user?.role] || []).map((item) => (
            <Link key={item.label} to={item.path} className="card menu-item link">
              {item.label}
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
