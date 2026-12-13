import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool } from './db.js';
import { errorHandler } from './utils.js';

import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import patientsRoutes from './routes/patients.js';
import servicesRoutes from './routes/services.js';
import visitsRoutes from './routes/visits.js';
import catalogRoutes from './routes/catalog.js';
import consultationsRoutes from './routes/consultations.js';
import pharmacyRoutes from './routes/pharmacy.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/patients', patientsRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/visits', visitsRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/consultations', consultationsRoutes);
app.use('/api/pharmacy', pharmacyRoutes);

app.get('/api/health', async (req, res) => {
  try {
    const r = await pool.query('SELECT COUNT(*) FROM services');
    res.json({ ok: true, services: Number(r.rows[0].count) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use((req, res) => res.status(404).json({ error: 'Route introuvable' }));
app.use(errorHandler);

app.listen(process.env.PORT, () => {
  console.log(`API sur http://localhost:${process.env.PORT}`);
});
