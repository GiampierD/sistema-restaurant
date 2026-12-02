import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const primaryFrontendUrl = rawOrigins[0] || 'http://localhost:5173';
const databaseUrl = (process.env.DATABASE_URL || '').trim();
const dbSsl =
  process.env.DB_SSL === 'true' ||
  (Boolean(databaseUrl) && process.env.DB_SSL !== 'false' && (process.env.NODE_ENV || 'development') === 'production');

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: primaryFrontendUrl,
  allowedOrigins: [...new Set([...rawOrigins, 'http://localhost:5173', 'http://127.0.0.1:5173'])],
  serveStatic: process.env.SERVE_STATIC === 'true',

  db: {
    connectionString: databaseUrl || null,
    ssl: dbSsl,
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'el_buen_sabor',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'el_buen_sabor_super_secreto_jwt_2026_peru',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
    mesaExpiresIn: process.env.JWT_MESA_EXPIRES_IN || '6h',
  },

  restaurant: {
    name: process.env.RESTAURANT_NAME || 'EL BUEN SABOR S.A.C.',
    ruc: process.env.RESTAURANT_RUC || '20601234567',
    address: process.env.RESTAURANT_ADDRESS || 'Av. Gastronomía Peruana 450, Lima - Perú',
    phone: process.env.RESTAURANT_PHONE || '(01) 456-7890',
    yapePlinNumber: process.env.YAPE_PLIN_NUMBER || '987 654 321',
    yapePlinOwner: process.env.YAPE_PLIN_OWNER || 'EL BUEN SABOR S.A.C.',
  },

  gemini: {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  },
};

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (env.allowedOrigins.includes(cleanOrigin)) {
    return true;
  }
  // En desarrollo permite dispositivos en la misma red Wi-Fi/LAN (escaneo de QR desde celulares)
  if (env.nodeEnv !== 'production') {
    return /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(
      cleanOrigin
    );
  }
  return false;
}
