import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { AppError } from './errorHandler.js';

export function signStaffToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      tipo: 'STAFF',
      rol: user.rol,
      nombre: user.nombre_completo,
      email: user.email,
      pisos: user.pisos || [],
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

export function signClienteMesaToken(session) {
  return jwt.sign(
    {
      tipo: 'CLIENTE_MESA',
      sesionMesaId: session.sesion_mesa_id,
      codigoSesion: session.codigo_sesion,
      mesaId: session.mesa_id,
      mesaCodigo: session.mesa_codigo,
      mesaNumero: session.mesa_numero,
      pisoId: session.piso_id,
      pisoNumero: session.piso_numero,
      pisoNombre: session.piso_nombre,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.mesaExpiresIn }
  );
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

async function resolveStaffFromPayload(payload) {
  const res = await query(
    `SELECT u.id, u.nombre_completo, u.email, u.activo, r.nombre AS rol,
            COALESCE(
              (SELECT json_agg(json_build_object('id', p.id, 'numero', p.numero, 'nombre', p.nombre) ORDER BY p.numero)
               FROM usuario_pisos up
               JOIN pisos p ON p.id = up.piso_id
               WHERE up.usuario_id = u.id),
              '[]'::json
            ) AS pisos
     FROM usuarios u
     JOIN roles r ON r.id = u.rol_id
     WHERE u.id = $1`,
    [payload.sub]
  );

  if (res.rows.length === 0 || !res.rows[0].activo) {
    throw new AppError(401, 'Usuario inactivo o no encontrado. Inicia sesión nuevamente.');
  }
  return res.rows[0];
}

async function resolveMesaFromPayload(payload) {
  const res = await query(
    `SELECT sm.id AS sesion_mesa_id, sm.codigo_sesion, sm.estado AS sesion_estado,
            m.id AS mesa_id, m.codigo AS mesa_codigo, m.numero AS mesa_numero, m.estado AS mesa_estado,
            p.id AS piso_id, p.numero AS piso_numero, p.nombre AS piso_nombre
     FROM sesiones_mesa sm
     JOIN mesas m ON m.id = sm.mesa_id
     JOIN pisos p ON p.id = m.piso_id
     WHERE sm.id = $1`,
    [payload.sesionMesaId]
  );

  if (res.rows.length === 0 || res.rows[0].sesion_estado !== 'ABIERTA') {
    throw new AppError(
      401,
      'Tu sesión de mesa ya fue cerrada. Escanea nuevamente el código QR de la mesa para continuar.',
      { code: 'MESA_SESION_CERRADA' }
    );
  }
  return res.rows[0];
}

export async function requireStaffAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) throw new AppError(401, 'Token de autenticación requerido.');

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.secret);
    } catch {
      throw new AppError(401, 'Token inválido o expirado.');
    }

    if (payload.tipo !== 'STAFF') {
      throw new AppError(403, 'Acceso restringido al personal del restaurante.');
    }

    req.user = await resolveStaffFromPayload(payload);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRoles(...rolesPermitidos) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Autenticación requerida.'));
    }
    if (!rolesPermitidos.includes(req.user.rol)) {
      return next(
        new AppError(403, `Acceso denegado. Se requiere rol: ${rolesPermitidos.join(', ')}.`)
      );
    }
    return next();
  };
}

export async function requireClienteMesaAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) throw new AppError(401, 'Escanea el QR de tu mesa para continuar.');

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.secret);
    } catch {
      throw new AppError(401, 'Sesión de mesa expirada. Vuelve a escanear el QR.');
    }

    if (payload.tipo !== 'CLIENTE_MESA') {
      throw new AppError(403, 'Token no corresponde a una sesión de mesa.');
    }

    req.mesaSession = await resolveMesaFromPayload(payload);
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireAnyAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) throw new AppError(401, 'Autenticación requerida.');

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.secret);
    } catch {
      throw new AppError(401, 'Token inválido o expirado.');
    }

    if (payload.tipo === 'STAFF') {
      req.user = await resolveStaffFromPayload(payload);
      req.authType = 'STAFF';
      return next();
    }

    if (payload.tipo === 'CLIENTE_MESA') {
      req.mesaSession = await resolveMesaFromPayload(payload);
      req.authType = 'CLIENTE_MESA';
      return next();
    }

    throw new AppError(401, 'Tipo de token no reconocido.');
  } catch (error) {
    next(error);
  }
}
