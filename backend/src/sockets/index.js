import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, isAllowedOrigin } from '../config/env.js';
import { query } from '../config/db.js';

let ioInstance = null;

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origen Socket no permitido'));
      },
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        socket.data.authType = 'PUBLIC';
        return next();
      }

      const payload = jwt.verify(token, env.jwt.secret);
      if (payload.tipo === 'STAFF') {
        const res = await query(
          `SELECT u.id, u.nombre_completo, u.activo, r.nombre AS rol,
                  COALESCE(
                    (SELECT array_agg(p.numero ORDER BY p.numero)
                     FROM usuario_pisos up
                     JOIN pisos p ON p.id = up.piso_id
                     WHERE up.usuario_id = u.id),
                    ARRAY[]::smallint[]
                  ) AS pisos_numeros
           FROM usuarios u
           JOIN roles r ON r.id = u.rol_id
           WHERE u.id = $1`,
          [payload.sub]
        );
        if (res.rows.length > 0 && res.rows[0].activo) {
          socket.data.authType = 'STAFF';
          socket.data.user = res.rows[0];
          return next();
        }
      } else if (payload.tipo === 'CLIENTE_MESA') {
        const res = await query(
          `SELECT sm.id AS sesion_mesa_id, sm.estado, m.id AS mesa_id, p.numero AS piso_numero
           FROM sesiones_mesa sm
           JOIN mesas m ON m.id = sm.mesa_id
           JOIN pisos p ON p.id = m.piso_id
           WHERE sm.id = $1`,
          [payload.sesionMesaId]
        );
        if (res.rows.length > 0 && res.rows[0].estado === 'ABIERTA') {
          socket.data.authType = 'CLIENTE_MESA';
          socket.data.mesaSession = res.rows[0];
          return next();
        }
      }
      return next();
    } catch {
      return next();
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join('carta');

    if (socket.data.authType === 'STAFF' && socket.data.user) {
      const { rol, pisos_numeros: pisos } = socket.data.user;
      socket.join('staff');
      socket.join(`rol:${rol.toLowerCase()}`);

      if (rol === 'COCINA') {
        socket.join('cocina');
      } else if (rol === 'CAJA') {
        socket.join('caja');
      } else if (rol === 'MOZO') {
        socket.join('mozos');
        (pisos || []).forEach((num) => socket.join(`piso:${num}`));
      } else if (rol === 'ADMIN') {
        socket.join('admin');
        socket.join('cocina');
        socket.join('caja');
        socket.join('mozos');
        socket.join('piso:1');
        socket.join('piso:2');
        socket.join('piso:3');
      }

      // Permite a un mozo o admin suscribirse temporalmente a otro piso
      socket.on('piso:suscribir', (pisoNumero) => {
        if (Number.isInteger(Number(pisoNumero))) {
          socket.join(`piso:${Number(pisoNumero)}`);
        }
      });
    } else if (socket.data.authType === 'CLIENTE_MESA' && socket.data.mesaSession) {
      const { mesa_id: mesaId, sesion_mesa_id: sesionId } = socket.data.mesaSession;
      socket.join(`mesa:${mesaId}`);
      socket.join(`sesion:${sesionId}`);
    }
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToMesa(mesaId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`mesa:${mesaId}`).emit(event, payload);
}

export function emitToSesion(sesionMesaId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`sesion:${sesionMesaId}`).emit(event, payload);
}

export function emitToPiso(pisoNumero, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`piso:${pisoNumero}`).to('admin').emit(event, payload);
}

export function emitToCocina(event, payload) {
  if (!ioInstance) return;
  ioInstance.to('cocina').to('admin').emit(event, payload);
}

export function emitToCaja(event, payload) {
  if (!ioInstance) return;
  ioInstance.to('caja').to('admin').emit(event, payload);
}

export function emitToCarta(event, payload) {
  if (!ioInstance) return;
  ioInstance.to('carta').emit(event, payload);
}

export function emitMesaActualizada(pisoNumero, payload) {
  if (!ioInstance) return;
  ioInstance
    .to(`piso:${pisoNumero}`)
    .to('mozos')
    .to('caja')
    .to('admin')
    .emit('mesa:actualizada', payload);
}
