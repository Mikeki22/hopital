import bcrypt from 'bcrypt';
import { pool } from './db.js';

const username = 'admin';
const fullName ='Administrateur';


const hash = await bcrypt.hash (password, 10);
const role = await pool.query ("SELECT id FROM roles WHERE code = 'ADMIN'");
 await pool.query(
`INSERT INTO users (username, full_name, password_hash, role_id)
VALUES ($1, $2, $3, $4)`,
[username, fullname, hash, role.rows[0].id]

 );

 console.log('Compte admin créé');
 await pool.end();