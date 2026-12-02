import pg from 'pg';
import { env } from './env.js';

const { Pool, types } = pg;

// Parsear NUMERIC (OID 1700) a Number en JS para evitar errores aritméticos con strings
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

const poolConfig = env.db.connectionString
  ? {
      connectionString: env.db.connectionString,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : false,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
    }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : false,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    };

export const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('[PostgreSQL] Error inesperado en cliente idle:', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Ejecuta un bloque de consultas dentro de una transacción ACID (BEGIN / COMMIT / ROLLBACK).
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function testConnection() {
  const res = await pool.query('SELECT NOW() AS now, current_database() AS db');
  return res.rows[0];
}
