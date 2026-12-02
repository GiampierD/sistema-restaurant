/**
 * Middleware ligero de Rate Limiting en memoria (sin dependencias externas).
 * Respeta `trust proxy` (`req.ip`), limpia entradas expiradas periódicamente y
 * devuelve cabeceras estándar `RateLimit-*` + `Retry-After` ante exceso de solicitudes.
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 60,
  message = 'Demasiadas solicitudes. Espera unos minutos e intenta nuevamente.',
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
} = {}) {
  const hits = new Map();

  // Limpieza periódica de ventanas vencidas (.unref() evita bloquear el cierre del proceso)
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  if (typeof cleanupInterval.unref === 'function') {
    cleanupInterval.unref();
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = String(keyGenerator(req) || 'unknown');

    // Límite de seguridad de memoria ante ataques con IPs aleatorias
    if (hits.size > 20000 && !hits.has(key)) {
      hits.clear();
    }

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(retryAfterSec));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        ok: false,
        error: message,
        reintentar_en_segundos: retryAfterSec,
      });
    }

    return next();
  };
}

// 1. Protección contra fuerza bruta en login de personal
export const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Demasiados intentos de inicio de sesión. Por seguridad, espera unos minutos antes de reintentar.',
});

// 2. Protección contra spam en creación/cancelación de reservas públicas
export const reservasWriteLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Has realizado demasiadas gestiones de reserva en poco tiempo. Espera unos minutos e intenta nuevamente.',
});

// 3. Protección contra fuerza bruta de códigos de reserva (RES-XXXXXX)
export const reservasConsultaLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: 'Demasiadas consultas de códigos de reserva. Espera un momento antes de volver a intentar.',
});

// 4. Protección de cuota de Gemini API en SaborBot (por sesión de mesa para no afectar a otras mesas en el mismo Wi-Fi)
export const chatbotLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  keyGenerator: (req) =>
    req.mesaSession?.sesion_mesa_id
      ? `mesa:${req.mesaSession.sesion_mesa_id}`
      : `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
  message: 'Has enviado varias consultas seguidas a SaborBot. Espera unos minutos para volver a preguntarle.',
});

// 5. Límite general amplio para proteger la API ante inundaciones sin afectar el salón
export const apiGeneralLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 450,
  message: 'Se superó el límite temporal de solicitudes al servidor. Intenta en unos segundos.',
});
