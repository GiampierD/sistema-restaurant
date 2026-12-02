import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import { requireStaffAuth, requireRoles } from '../../middlewares/auth.js';
import { reservasWriteLimiter, reservasConsultaLimiter } from '../../middlewares/rateLimiter.js';
import { emitToPiso, emitMesaActualizada } from '../../sockets/index.js';

const router = Router();

const DURACION_DEFAULT_MIN = 120;

const crearReservaSchema = z.object({
  piso_id: z.number().int().positive(),
  nombre_cliente: z.string().min(3, 'Ingresa tu nombre completo.').max(120),
  telefono: z
    .string()
    .min(7, 'Ingresa un teléfono o WhatsApp válido.')
    .max(25),
  email: z.string().email('Correo electrónico inválido.').optional().or(z.literal('')).nullable(),
  cantidad_personas: z.number().int().min(1).max(20),
  fecha_reserva: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (YYYY-MM-DD).'),
  hora_reserva: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora inválido (HH:MM).'),
  notas: z.string().max(300).optional().nullable(),
});

function validarHorarioReserva(fechaStr, horaStr) {
  const [h, m] = horaStr.split(':').map(Number);
  const minutosDia = h * 60 + m;
  // Horario de atención: 11:30 a 22:30
  if (minutosDia < 11 * 60 + 30 || minutosDia > 22 * 60 + 30) {
    throw new AppError(400, 'El horario de reservas es de 11:30 a. m. a 10:30 p. m.');
  }

  const hoy = new Date();
  const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(
    hoy.getDate()
  ).padStart(2, '0')}`;
  if (fechaStr < hoyStr) {
    throw new AppError(400, 'No puedes reservar en una fecha pasada.');
  }
}

/**
 * Busca mesas disponibles en un piso (o todos) para fecha/hora/personas sin solapamiento de ±2 horas.
 */
async function buscarMesasLibres(db, { pisoId = null, fecha, hora, personas }) {
  const params = [fecha, hora, DURACION_DEFAULT_MIN, personas];
  let filtroPiso = '';
  if (pisoId) {
    params.push(pisoId);
    filtroPiso = `AND m.piso_id = $${params.length}`;
  }

  const res = await db.query(
    `SELECT m.id, m.piso_id, m.numero, m.codigo, m.capacidad,
            p.numero AS piso_numero, p.nombre AS piso_nombre
     FROM mesas m
     JOIN pisos p ON p.id = m.piso_id
     WHERE m.activo = TRUE
       AND p.activo = TRUE
       AND m.estado <> 'MANTENIMIENTO'
       AND m.capacidad >= $4
       ${filtroPiso}
       AND NOT EXISTS (
         SELECT 1 FROM reservas r
         WHERE r.mesa_id = m.id
           AND r.fecha_reserva = $1::date
           AND r.estado IN ('PENDIENTE', 'CONFIRMADA', 'CHECKIN')
           AND (
             r.hora_reserva < ($2::time + make_interval(mins => $3))
             AND (r.hora_reserva + make_interval(mins => r.duracion_min)) > $2::time
           )
       )
     ORDER BY m.capacidad ASC, p.numero ASC, m.numero ASC`,
    params
  );
  return res.rows;
}

// GET /api/reservas/disponibilidad - Consulta pública de disponibilidad por piso sin exponer QR
router.get(
  '/disponibilidad',
  asyncHandler(async (req, res) => {
    const fecha = String(req.query.fecha || '');
    const hora = String(req.query.hora || '');
    const personas = Number(req.query.personas || 2);
    const pisoId = req.query.pisoId ? Number(req.query.pisoId) : null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}/.test(hora)) {
      throw new AppError(400, 'Indica fecha (YYYY-MM-DD) y hora (HH:MM) para consultar disponibilidad.');
    }
    validarHorarioReserva(fecha, hora);

    const libres = await buscarMesasLibres({ query }, { pisoId, fecha, hora, personas });
    const pisosRes = await query(`SELECT id, numero, nombre, descripcion FROM pisos WHERE activo = TRUE ORDER BY numero`);

    const resumenPorPiso = pisosRes.rows.map((p) => {
      const delPiso = libres.filter((m) => m.piso_id === p.id);
      return {
        ...p,
        disponible: delPiso.length > 0,
        mesas_libres: delPiso.length,
      };
    });

    res.json({
      ok: true,
      disponible: libres.length > 0,
      mesas_disponibles: libres.length,
      pisos: resumenPorPiso,
    });
  })
);

// POST /api/reservas - Cliente crea una reserva desde la portada pública "/"
router.post(
  '/',
  reservasWriteLimiter,
  asyncHandler(async (req, res) => {
    const data = crearReservaSchema.parse(req.body);
    validarHorarioReserva(data.fecha_reserva, data.hora_reserva);

    const reserva = await withTransaction(async (client) => {
      // Bloquear piso para evitar doble asignación concurrente
      const pisoRes = await client.query(
        `SELECT id, numero, nombre FROM pisos WHERE id = $1 AND activo = TRUE FOR SHARE`,
        [data.piso_id]
      );
      if (pisoRes.rows.length === 0) {
        throw new AppError(404, 'El piso seleccionado no está disponible.');
      }

      const mesasLibres = await buscarMesasLibres(client, {
        pisoId: data.piso_id,
        fecha: data.fecha_reserva,
        hora: data.hora_reserva,
        personas: data.cantidad_personas,
      });

      if (mesasLibres.length === 0) {
        throw new AppError(
          409,
          `No hay mesas disponibles para ${data.cantidad_personas} persona(s) en ${pisoRes.rows[0].nombre} en ese horario. Prueba otro piso u otra hora.`
        );
      }

      const mesaAsignada = mesasLibres[0]; // Menor capacidad que cubre al grupo (asignación óptima)
      const codigo = `RES-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const ins = await client.query(
        `INSERT INTO reservas
         (codigo, piso_id, mesa_id, nombre_cliente, telefono, email,
          cantidad_personas, fecha_reserva, hora_reserva, duracion_min, estado, notas)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::time, $10, 'CONFIRMADA', $11)
         RETURNING id, codigo, piso_id, mesa_id, nombre_cliente, telefono, email,
                   cantidad_personas, TO_CHAR(fecha_reserva, 'YYYY-MM-DD') AS fecha_reserva,
                   TO_CHAR(hora_reserva, 'HH24:MI') AS hora_reserva, duracion_min, estado, notas, created_at`,
        [
          codigo,
          data.piso_id,
          mesaAsignada.id,
          data.nombre_cliente.trim(),
          data.telefono.trim(),
          data.email?.trim() || null,
          data.cantidad_personas,
          data.fecha_reserva,
          data.hora_reserva,
          DURACION_DEFAULT_MIN,
          data.notas?.trim() || null,
        ]
      );

      return {
        ...ins.rows[0],
        piso_numero: mesaAsignada.piso_numero,
        piso_nombre: mesaAsignada.piso_nombre,
        mesa_codigo: mesaAsignada.codigo,
        mesa_capacidad: mesaAsignada.capacidad,
      };
    });

    emitToPiso(reserva.piso_numero, 'reserva:nueva', reserva);

    res.status(201).json({
      ok: true,
      mensaje: `¡Reserva confirmada! Tu código es ${reserva.codigo}.`,
      reserva,
    });
  })
);

// GET /api/reservas/consultar/:codigo - Cliente consulta su reserva por código
router.get(
  '/consultar/:codigo',
  reservasConsultaLimiter,
  asyncHandler(async (req, res) => {
    const codigo = String(req.params.codigo || '').trim().toUpperCase();
    const result = await query(
      `SELECT r.codigo, r.nombre_cliente, r.cantidad_personas,
              TO_CHAR(r.fecha_reserva, 'YYYY-MM-DD') AS fecha_reserva,
              TO_CHAR(r.hora_reserva, 'HH24:MI') AS hora_reserva,
              r.estado, r.notas, r.created_at,
              p.numero AS piso_numero, p.nombre AS piso_nombre,
              m.codigo AS mesa_codigo
       FROM reservas r
       JOIN pisos p ON p.id = r.piso_id
       LEFT JOIN mesas m ON m.id = r.mesa_id
       WHERE UPPER(r.codigo) = $1`,
      [codigo]
    );

    if (result.rows.length === 0) {
      throw new AppError(404, 'No encontramos ninguna reserva con ese código.');
    }

    res.json({ ok: true, reserva: result.rows[0] });
  })
);

// PATCH /api/reservas/consultar/:codigo/cancelar - Cliente cancela su reserva validando teléfono
router.patch(
  '/consultar/:codigo/cancelar',
  reservasWriteLimiter,
  asyncHandler(async (req, res) => {
    const codigo = String(req.params.codigo || '').trim().toUpperCase();
    const { telefono } = z.object({ telefono: z.string().min(4) }).parse(req.body);
    const telNorm = telefono.replace(/\D/g, '');

    const resFind = await query(
      `SELECT r.id, r.telefono, r.estado, p.numero AS piso_numero
       FROM reservas r JOIN pisos p ON p.id = r.piso_id
       WHERE UPPER(r.codigo) = $1`,
      [codigo]
    );
    if (resFind.rows.length === 0) throw new AppError(404, 'Reserva no encontrada.');
    const row = resFind.rows[0];

    if (row.telefono.replace(/\D/g, '') !== telNorm) {
      throw new AppError(403, 'El teléfono ingresado no coincide con el titular de la reserva.');
    }
    if (!['PENDIENTE', 'CONFIRMADA'].includes(row.estado)) {
      throw new AppError(400, `La reserva ya está en estado ${row.estado} y no puede cancelarse.`);
    }

    await query(`UPDATE reservas SET estado = 'CANCELADA' WHERE id = $1`, [row.id]);
    emitToPiso(row.piso_numero, 'reserva:actualizada', { id: row.id, estado: 'CANCELADA' });

    res.json({ ok: true, mensaje: 'Tu reserva fue cancelada correctamente.' });
  })
);

// GET /api/reservas - Staff (Mozo/Admin/Caja) lista reservas filtradas por fecha, piso y estado
router.get(
  '/',
  requireStaffAuth,
  requireRoles('ADMIN', 'MOZO', 'CAJA'),
  asyncHandler(async (req, res) => {
    const { fecha, pisoNumero, estado, incluirPasadas } = req.query;
    const params = [];
    const conditions = [];

    if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) {
      params.push(String(fecha));
      conditions.push(`r.fecha_reserva = $${params.length}::date`);
    } else if (incluirPasadas !== 'true') {
      conditions.push(`r.fecha_reserva >= CURRENT_DATE`);
    }

    if (pisoNumero) {
      params.push(Number(pisoNumero));
      conditions.push(`p.numero = $${params.length}`);
    }
    if (estado) {
      params.push(String(estado).toUpperCase());
      conditions.push(`r.estado = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await query(
      `SELECT r.id, r.codigo, r.piso_id, r.mesa_id, r.nombre_cliente, r.telefono, r.email,
              r.cantidad_personas,
              TO_CHAR(r.fecha_reserva, 'YYYY-MM-DD') AS fecha_reserva,
              TO_CHAR(r.hora_reserva, 'HH24:MI') AS hora_reserva,
              r.duracion_min, r.estado, r.notas, r.created_at,
              p.numero AS piso_numero, p.nombre AS piso_nombre,
              m.codigo AS mesa_codigo, m.capacidad AS mesa_capacidad, m.estado AS mesa_estado
       FROM reservas r
       JOIN pisos p ON p.id = r.piso_id
       LEFT JOIN mesas m ON m.id = r.mesa_id
       ${where}
       ORDER BY r.fecha_reserva ASC, r.hora_reserva ASC`,
      params
    );

    res.json({ ok: true, reservas: result.rows });
  })
);

// PATCH /api/reservas/:id/estado - Staff gestiona estados (CONFIRMADA, CHECKIN, COMPLETADA, CANCELADA, NO_SHOW)
router.patch(
  '/:id/estado',
  requireStaffAuth,
  requireRoles('ADMIN', 'MOZO', 'CAJA'),
  asyncHandler(async (req, res) => {
    const reservaId = Number(req.params.id);
    const { estado } = z
      .object({
        estado: z.enum(['PENDIENTE', 'CONFIRMADA', 'CHECKIN', 'COMPLETADA', 'CANCELADA', 'NO_SHOW']),
      })
      .parse(req.body);

    const data = await withTransaction(async (client) => {
      const curRes = await client.query(
        `SELECT r.*, p.numero AS piso_numero, m.codigo AS mesa_codigo
         FROM reservas r
         JOIN pisos p ON p.id = r.piso_id
         LEFT JOIN mesas m ON m.id = r.mesa_id
         WHERE r.id = $1 FOR UPDATE OF r`,
        [reservaId]
      );
      if (curRes.rows.length === 0) throw new AppError(404, 'Reserva no encontrada.');
      const reserva = curRes.rows[0];

      await client.query(
        `UPDATE reservas SET estado = $1, atendida_por_usuario_id = $2 WHERE id = $3`,
        [estado, req.user.id, reservaId]
      );

      // Al marcar CHECKIN (clientes llegaron), abrir sesión en la mesa asignada automáticamente
      if (estado === 'CHECKIN' && reserva.mesa_id) {
        const sesRes = await client.query(
          `SELECT id FROM sesiones_mesa WHERE mesa_id = $1 AND estado = 'ABIERTA'`,
          [reserva.mesa_id]
        );
        if (sesRes.rows.length === 0) {
          const codigoSesion = `SES-${reserva.mesa_codigo}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          await client.query(
            `INSERT INTO sesiones_mesa (mesa_id, codigo_sesion, estado) VALUES ($1, $2, 'ABIERTA')`,
            [reserva.mesa_id, codigoSesion]
          );
        }
        await client.query(`UPDATE mesas SET estado = 'OCUPADA' WHERE id = $1`, [reserva.mesa_id]);
      }

      return reserva;
    });

    emitToPiso(data.piso_numero, 'reserva:actualizada', {
      id: reservaId,
      estado,
      mesa_codigo: data.mesa_codigo,
    });
    if (estado === 'CHECKIN' && data.mesa_id) {
      emitMesaActualizada(data.piso_numero, {
        mesa_id: data.mesa_id,
        mesa_codigo: data.mesa_codigo,
        piso_numero: data.piso_numero,
        estado: 'OCUPADA',
      });
    }

    res.json({
      ok: true,
      mensaje:
        estado === 'CHECKIN'
          ? `Check-in realizado. Mesa ${data.mesa_codigo} lista para que los comensales escaneen su QR.`
          : `Reserva actualizada a ${estado}.`,
    });
  })
);

export default router;
