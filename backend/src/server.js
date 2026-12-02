import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, isAllowedOrigin } from './config/env.js';
import { pool, testConnection } from './config/db.js';
import { initSocket } from './sockets/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { apiGeneralLimiter } from './middlewares/rateLimiter.js';

import authRoutes from './modules/auth/auth.routes.js';
import pisosRoutes from './modules/pisos/pisos.routes.js';
import cartaRoutes from './modules/carta/carta.routes.js';
import pedidosRoutes from './modules/pedidos/pedidos.routes.js';
import pagosRoutes from './modules/pagos/pagos.routes.js';
import alertasRoutes from './modules/alertas/alertas.routes.js';
import chatbotRoutes from './modules/chatbot/chatbot.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import reservasRoutes from './modules/reservas/reservas.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = http.createServer(app);

// Confía en reverse proxies en producción (Render, Railway, Nginx, Cloudflare)
app.set('trust proxy', 1);

// Middlewares globales
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error('Origen no permitido por CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

// Inicializar Socket.io
initSocket(httpServer);

// Raíz informativa de la API (cuando el frontend corre por separado en Vercel)
if (!env.serveStatic) {
  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      servicio: 'El Buen Sabor API',
      entorno: env.nodeEnv,
      health: '/api/health',
    });
  });
}

// Healthcheck (usado por Render / Railway / monitoreo)
app.get('/api/health', async (_req, res) => {
  try {
    const db = await testConnection();
    res.json({
      ok: true,
      servicio: 'El Buen Sabor API',
      entorno: env.nodeEnv,
      db: db.db,
      hora_db: db.now,
      chatbot_gemini_activo: Boolean(env.gemini.apiKey),
      gemini_modelo: env.gemini.model,
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      servicio: 'El Buen Sabor API',
      error: 'Sin conexión a PostgreSQL: ' + error.message,
    });
  }
});

// Protección general anti-abuso en toda la API
app.use('/api', apiGeneralLimiter);

// Rutas de módulos
app.use('/api/auth', authRoutes);
app.use('/api/pisos', pisosRoutes);
app.use('/api/carta', cartaRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/alertas', alertasRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reservas', reservasRoutes);

// 404 exclusivo para rutas /api/*
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'Ruta de API no encontrada.' });
});

// Opcional: servir frontend compilado en despliegue unificado (SERVE_STATIC=true)
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
if (env.serveStatic && fs.existsSync(frontendDistDir)) {
  app.use(
    '/assets',
    express.static(path.join(frontendDistDir, 'assets'), {
      maxAge: '1y',
      immutable: true,
    })
  );
  app.use(
    '/images',
    express.static(path.join(frontendDistDir, 'images'), {
      maxAge: '7d',
    })
  );
  app.use(express.static(frontendDistDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
} else {
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'Ruta de API no encontrada.' });
  });
}

// Manejador global de errores
app.use(errorHandler);

httpServer.listen(env.port, async () => {
  console.log(`\n🔥 Servidor "El Buen Sabor" (${env.nodeEnv}) escuchando en puerto ${env.port}`);
  if (
    env.nodeEnv === 'production' &&
    env.jwt.secret === 'el_buen_sabor_super_secreto_jwt_2026_peru'
  ) {
    console.warn('⚠️  [SEGURIDAD] Configura una variable JWT_SECRET aleatoria en producción.');
  }
  try {
    const db = await testConnection();
    console.log(`✅ PostgreSQL conectado (${db.db}) - ${db.now}`);
  } catch (err) {
    console.error('❌ Error conectando a PostgreSQL:', err.message);
    console.error('   Revisa tus variables de entorno (DATABASE_URL o DB_HOST/DB_USER/DB_PASSWORD).');
  }
});

// Apagado limpio en despliegues cloud (SIGTERM / SIGINT)
function gracefulShutdown(signal) {
  console.log(`\n⏳ Señal ${signal} recibida. Cerrando servidor limpiamente...`);
  httpServer.close(async () => {
    try {
      await pool.end();
    } finally {
      process.exit(0);
    }
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
