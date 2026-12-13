import { pool } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (m) => new HttpError(400, m);
export const notFound = (m = 'Introuvable') => new HttpError(404, m);
export const forbidden = (m = 'Accès refusé') => new HttpError(403, m);

export function toId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw bad('Identifiant invalide');
  return n;
}


export function assertServiceAccess(user, serviceId) {
  if (user.role === 'MEDECIN' && user.service_id !== serviceId) {
    throw forbidden("Ce patient n'appartient pas à ton service");
  }
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}


export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON invalide' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Cette valeur existe déjà' });
  }
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Référence inexistante ou élément encore utilisé' });
  }
  if (['22P02', '22007', '22003', '23514'].includes(err.code)) {
    return res.status(400).json({ error: 'Valeur invalide' });
  }
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
}
