import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Patients from './pages/Patients.jsx';
import Visits from './pages/Visits.jsx';
import Doctor from './pages/Doctor.jsx';
import Consultation from './pages/Consultation.jsx';
import Pharmacy from './pages/Pharmacy.jsx';
import Invoice from './pages/Invoice.jsx';
import Users from './pages/Users.jsx';
import Services from './pages/Services.jsx';
import Catalog from './pages/Catalog.jsx';
import { getToken } from './api.js';


function Private({ children }) {
  return getToken() ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/dashboard" element={<Private><Dashboard /></Private>} />
        <Route path="/patients" element={<Private><Patients /></Private>} />
        <Route path="/visits" element={<Private><Visits /></Private>} />
        <Route path="/doctor" element={<Private><Doctor /></Private>} />
        <Route path="/consultation/:visitId" element={<Private><Consultation /></Private>} />
        <Route path="/pharmacy" element={<Private><Pharmacy /></Private>} />
        <Route path="/invoice/:id" element={<Private><Invoice /></Private>} />
        <Route path="/users" element={<Private><Users /></Private>} />
        <Route path="/services" element={<Private><Services /></Private>} />
        <Route path="/catalog" element={<Private><Catalog /></Private>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
