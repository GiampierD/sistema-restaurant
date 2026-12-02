import { Router } from 'express';
import crypto from 'crypto';
import os from 'os';
import QRCode from 'qrcode';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import {
  requireStaffAuth,
  requireRoles,
  requireClienteMesaAuth,
  signClienteMesaToken,
} from '../../middlewares/auth.js';
import { emitMesaActualizada, emitToMesa, emitToSesion } from '../../sockets/index.js';

const router = Router();

const crearMesaSchema = z.object({
  piso_id: z.number().int().positive(),
  numero: z.number().int().positive(),
  capacidad: z.number().int().min(1).max(20).default(4),
});

const actualizarMesaSchema = z.object({
  capacidad: z.number().int().min(1).max(20).optional(),
  estado: z.enum(['DISPONIBLE', 'OCUPADA', 'MANTENIMIENTO']).optional(),
  activo: z.boolean().optional(),
});

// GET /api/pisos - Lista los 3 pisos con resumen en vivo (público sin tokens QR)
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT p.id, p.numero, p.nombre, p.descripcion, p.activo,
              COUNT(m.id) FILTER (WHERE m.activo = TRUE)::int AS total_mesas,
              COUNT(m.id) FILTER (WHERE m.activo = TRUE AND m.estado = 'DISPONIBLE')::int AS disponibles,
              COUNT(m.id) FILTER (WHERE m.activo = TRUE AND m.estado = 'OCUPADA')::int AS ocupadas,
              COALESCE(MAX(m.capacidad) FILTER (WHERE m.activo = TRUE), 4)::int AS capacidad_maxima
       FROM pisos p
       LEFT JOIN mesas m ON m.piso_id = p.id
       WHERE p.activo = TRUE
       GROUP BY p.id
       ORDER BY p.numero ASC`
    );
    res.json({ ok: true, pisos: result.rows, restaurante: env.restaurant });
  })
);

// GET /api/pisos/red-local - Detecta IPs Wi-Fi/LAN para generar QR escaneables desde celulares (Solo Admin)
router.get(
  '/red-local',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (_req, res) => {
    const interfaces = os.networkInterfaces();
    const urls = [];
    for (const [name, addrs] of Object.entries(interfaces)) {
      for (const addr of addrs || []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          urls.push({
            interfaz: name,
            ip: addr.address,
            url: `http://${addr.address}:5173`,
          });
        }
      }
    }
    res.json({ ok: true, urls, defaultUrl: env.frontendUrl });
  })
);

// GET /api/pisos/mesas - Mapa de mesas por piso con conteo de pedidos activos y alertas
router.get(
  '/mesas',
  requireStaffAuth,
  asyncHandler(async (req, res) => {
    const { pisoNumero, pisoId } = req.query;
    const params = [];
    const conditions = ['m.activo = TRUE'];

    if (pisoNumero) {
      params.push(Number(pisoNumero));
      conditions.push(`p.numero = $${params.length}`);
    }
    if (pisoId) {
      params.push(Number(pisoId));
      conditions.push(`p.id = $${params.length}`);
    }

    const result = await query(
      `SELECT m.id, m.piso_id, p.numero AS piso_numero, p.nombre AS piso_nombre,
              m.numero, m.codigo, m.capacidad, m.estado, m.qr_token, m.activo,
              sm.id AS sesion_mesa_id, sm.abierta_en,
              COALESCE((
                SELECT COUNT(*)::int FROM pedidos ped
                WHERE ped.sesion_mesa_id = sm.id AND ped.estado = 'PENDIENTE_PAGO'
              ), 0) AS pedidos_pendiente_pago,
              COALESCE((
                SELECT COUNT(*)::int FROM pedidos ped
                WHERE ped.sesion_mesa_id = sm.id AND ped.estado = 'POR_VALIDAR_PAGO'
              ), 0) AS pedidos_por_validar,
              COALESCE((
                SELECT COUNT(*)::int FROM pedidos ped
                WHERE ped.sesion_mesa_id = sm.id AND ped.estado IN ('PAGADO', 'EN_PREPARACION')
              ), 0) AS pedidos_en_cocina,
              COALESCE((
                SELECT COUNT(*)::int FROM pedidos ped
                WHERE ped.sesion_mesa_id = sm.id AND ped.estado = 'LISTO'
              ), 0) AS pedidos_listos,
              COALESCE((
                SELECT COUNT(*)::int FROM pedidos ped
                WHERE ped.sesion_mesa_id = sm.id AND ped.estado = 'ENTREGADO'
              ), 0) AS pedidos_entregados,
              COALESCE((
                SELECT COUNT(*)::int FROM alertas_mesa am
                WHERE am.sesion_mesa_id = sm.id AND am.estado = 'PENDIENTE'
              ), 0) AS alertas_pendientes
       FROM mesas m
       JOIN pisos p ON p.id = m.piso_id
       LEFT JOIN sesiones_mesa sm ON sm.mesa_id = m.id AND sm.estado = 'ABIERTA'
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.numero ASC, m.numero ASC`,
      params
    );

    res.json({ ok: true, mesas: result.rows });
  })
);

// POST /api/pisos/qr/:qrToken/ingresar - Cliente escanea QR físico de su mesa y abre/recupera sesión
router.post(
  '/qr/:qrToken/ingresar',
  asyncHandler(async (req, res) => {
    const { qrToken } = req.params;

    const sessionData = await withTransaction(async (client) => {
      const mesaRes = await client.query(
        `SELECT m.id AS mesa_id, m.codigo AS mesa_codigo, m.numero AS mesa_numero,
                m.capacidad, m.estado AS mesa_estado, m.activo,
                p.id AS piso_id, p.numero AS piso_numero, p.nombre AS piso_nombre
         FROM mesas m
         JOIN pisos p ON p.id = m.piso_id
         WHERE m.qr_token = $1
         FOR UPDATE OF m`,
        [qrToken]
      );

      if (mesaRes.rows.length === 0 || !mesaRes.rows[0].activo) {
        throw new AppError(404, 'Código QR no válido o mesa inactiva.');
      }

      const mesa = mesaRes.rows[0];
      if (mesa.mesa_estado === 'MANTENIMIENTO') {
        throw new AppError(400, `La mesa ${mesa.mesa_codigo} está en mantenimiento.`);
      }

      let sesionRes = await client.query(
        `SELECT id AS sesion_mesa_id, codigo_sesion, abierta_en
         FROM sesiones_mesa
         WHERE mesa_id = $1 AND estado = 'ABIERTA'`,
        [mesa.mesa_id]
      );

      let recienAbierta = false;
      if (sesionRes.rows.length === 0) {
        const codigoSesion = `SES-${mesa.mesa_codigo}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        sesionRes = await client.query(
          `INSERT INTO sesiones_mesa (mesa_id, codigo_sesion, estado)
           VALUES ($1, $2, 'ABIERTA')
           RETURNING id AS sesion_mesa_id, codigo_sesion, abierta_en`,
          [mesa.mesa_id, codigoSesion]
        );
        await client.query(`UPDATE mesas SET estado = 'OCUPADA' WHERE id = $1`, [mesa.mesa_id]);
        recienAbierta = true;
      } else if (mesa.mesa_estado !== 'OCUPADA') {
        await client.query(`UPDATE mesas SET estado = 'OCUPADA' WHERE id = $1`, [mesa.mesa_id]);
      }

      return {
        ...mesa,
        mesa_estado: 'OCUPADA',
        ...sesionRes.rows[0],
        recienAbierta,
      };
    });

    if (sessionData.recienAbierta) {
      emitMesaActualizada(sessionData.piso_numero, {
        mesa_id: sessionData.mesa_id,
        mesa_codigo: sessionData.mesa_codigo,
        piso_numero: sessionData.piso_numero,
        estado: 'OCUPADA',
        sesion_mesa_id: sessionData.sesion_mesa_id,
      });
    }

    const token = signClienteMesaToken(sessionData);
    res.json({
      ok: true,
      token,
      mesa: sessionData,
      restaurante: env.restaurant,
    });
  })
);

// GET /api/pisos/mi-mesa - Valida y retorna la sesión activa del cliente QR
router.get(
  '/mi-mesa',
  requireClienteMesaAuth,
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      mesa: req.mesaSession,
      restaurante: env.restaurant,
    });
  })
);

// POST /api/pisos/mesas/:id/abrir - Mozo o Admin abre sesión manualmente (para pedido asistido)
router.post(
  '/mesas/:id/abrir',
  requireStaffAuth,
  requireRoles('MOZO', 'ADMIN', 'CAJA'),
  asyncHandler(async (req, res) => {
    const mesaId = Number(req.params.id);

    const data = await withTransaction(async (client) => {
      const mesaRes = await client.query(
        `SELECT m.id, m.codigo, m.estado, m.activo, p.numero AS piso_numero
         FROM mesas m JOIN pisos p ON p.id = m.piso_id
         WHERE m.id = $1 FOR UPDATE OF m`,
        [mesaId]
      );
      if (mesaRes.rows.length === 0 || !mesaRes.rows[0].activo) {
        throw new AppError(404, 'Mesa no encontrada.');
      }
      const mesa = mesaRes.rows[0];
      if (mesa.estado === 'MANTENIMIENTO') {
        throw new AppError(400, 'La mesa está en mantenimiento.');
      }

      let sesionRes = await client.query(
        `SELECT id, codigo_sesion FROM sesiones_mesa WHERE mesa_id = $1 AND estado = 'ABIERTA'`,
        [mesaId]
      );
      if (sesionRes.rows.length === 0) {
        const codigoSesion = `SES-${mesa.codigo}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        sesionRes = await client.query(
          `INSERT INTO sesiones_mesa (mesa_id, codigo_sesion, estado)
           VALUES ($1, $2, 'ABIERTA') RETURNING id, codigo_sesion`,
          [mesaId, codigoSesion]
        );
      }
      await client.query(`UPDATE mesas SET estado = 'OCUPADA' WHERE id = $1`, [mesaId]);
      return { mesa, sesion: sesionRes.rows[0] };
    });

    emitMesaActualizada(data.mesa.piso_numero, {
      mesa_id: data.mesa.id,
      mesa_codigo: data.mesa.codigo,
      piso_numero: data.mesa.piso_numero,
      estado: 'OCUPADA',
      sesion_mesa_id: data.sesion.id,
    });

    res.json({ ok: true, sesion_mesa_id: data.sesion.id, mesa: data.mesa });
  })
);

// POST /api/pisos/mesas/:id/liberar - Mozo/Caja/Admin cierra sesión y libera la mesa al retirarse el cliente
router.post(
  '/mesas/:id/liberar',
  requireStaffAuth,
  requireRoles('MOZO', 'CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const mesaId = Number(req.params.id);
    const forzar = Boolean(req.body?.forzar) && req.user.rol === 'ADMIN';

    const resultado = await withTransaction(async (client) => {
      const mesaRes = await client.query(
        `SELECT m.id, m.codigo, m.estado, p.numero AS piso_numero
         FROM mesas m JOIN pisos p ON p.id = m.piso_id
         WHERE m.id = $1 FOR UPDATE OF m`,
        [mesaId]
      );
      if (mesaRes.rows.length === 0) {
        throw new AppError(404, 'Mesa no encontrada.');
      }
      const mesa = mesaRes.rows[0];

      const sesionRes = await client.query(
        `SELECT id FROM sesiones_mesa WHERE mesa_id = $1 AND estado = 'ABIERTA' FOR UPDATE`,
        [mesaId]
      );

      let sesionId = null;
      if (sesionRes.rows.length > 0) {
        sesionId = sesionRes.rows[0].id;

        // Validar que no haya pedidos PAGADOS aún en cocina o listos sin entregar
        const activosRes = await client.query(
          `SELECT codigo, estado FROM pedidos
           WHERE sesion_mesa_id = $1 AND estado IN ('PAGADO', 'EN_PREPARACION', 'LISTO')`,
          [sesionId]
        );
        if (activosRes.rows.length > 0 && !forzar) {
          throw new AppError(
            400,
            `No se puede liberar la mesa ${mesa.codigo}: aún tiene ${activosRes.rows.length} pedido(s) pagado(s) pendiente(s) de entrega.`
          );
        }

        // Cancelar pedidos impagos abandonados en la sesión
        await client.query(
          `UPDATE pedidos SET estado = 'CANCELADO'
           WHERE sesion_mesa_id = $1 AND estado IN ('PENDIENTE_PAGO', 'POR_VALIDAR_PAGO')`,
          [sesionId]
        );
        await client.query(
          `UPDATE pagos SET estado = 'RECHAZADO'
           WHERE pedido_id IN (SELECT id FROM pedidos WHERE sesion_mesa_id = $1 AND estado = 'CANCELADO')
             AND estado IN ('PENDIENTE', 'POR_VALIDAR')`,
          [sesionId]
        );

        // Marcar alertas pendientes como atendidas
        await client.query(
          `UPDATE alertas_mesa
           SET estado = 'ATENDIDA', atendida_por_usuario_id = $1, atendida_en = NOW()
           WHERE sesion_mesa_id = $2 AND estado = 'PENDIENTE'`,
          [req.user.id, sesionId]
        );

        // Cerrar sesión de mesa
        await client.query(
          `UPDATE sesiones_mesa
           SET estado = 'CERRADA', cerrada_en = NOW(), cerrada_por_usuario_id = $1
           WHERE id = $2`,
          [req.user.id, sesionId]
        );
      }

      await client.query(`UPDATE mesas SET estado = 'DISPONIBLE' WHERE id = $1`, [mesaId]);
      return { mesa, sesionId };
    });

    if (resultado.sesionId) {
      emitToSesion(resultado.sesionId, 'sesion:cerrada', {
        mesa_id: resultado.mesa.id,
        mensaje: 'Gracias por tu visita a El Buen Sabor. La mesa ha sido liberada.',
      });
    }
    emitToMesa(resultado.mesa.id, 'sesion:cerrada', {
      mesa_id: resultado.mesa.id,
      mensaje: 'Gracias por tu visita a El Buen Sabor. La mesa ha sido liberada.',
    });
    emitMesaActualizada(resultado.mesa.piso_numero, {
      mesa_id: resultado.mesa.id,
      mesa_codigo: resultado.mesa.codigo,
      piso_numero: resultado.mesa.piso_numero,
      estado: 'DISPONIBLE',
      sesion_mesa_id: null,
    });

    res.json({
      ok: true,
      mensaje: `Mesa ${resultado.mesa.codigo} liberada correctamente.`,
    });
  })
);

// POST /api/pisos/mesas - Crear mesa (Admin)
router.post(
  '/mesas',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { piso_id, numero, capacidad } = crearMesaSchema.parse(req.body);
    const pisoRes = await query(`SELECT id, numero FROM pisos WHERE id = $1`, [piso_id]);
    if (pisoRes.rows.length === 0) throw new AppError(404, 'Piso no encontrado.');

    const pisoNum = pisoRes.rows[0].numero;
    const codigo = `P${pisoNum}-M${String(numero).padStart(2, '0')}`;
    const qrToken = `ebs-p${pisoNum}-m${String(numero).padStart(2, '0')}-${crypto.randomBytes(6).toString('hex')}`;

    const insertRes = await query(
      `INSERT INTO mesas (piso_id, numero, codigo, capacidad, qr_token)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [piso_id, numero, codigo, capacidad, qrToken]
    );

    res.status(201).json({ ok: true, mesa: insertRes.rows[0] });
  })
);

// PUT /api/pisos/mesas/:id - Actualizar mesa (Admin)
router.put(
  '/mesas/:id',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const mesaId = Number(req.params.id);
    const data = actualizarMesaSchema.parse(req.body);

    const fields = [];
    const values = [];
    if (data.capacidad !== undefined) {
      values.push(data.capacidad);
      fields.push(`capacidad = $${values.length}`);
    }
    if (data.estado !== undefined) {
      values.push(data.estado);
      fields.push(`estado = $${values.length}`);
    }
    if (data.activo !== undefined) {
      values.push(data.activo);
      fields.push(`activo = $${values.length}`);
    }
    if (fields.length === 0) throw new AppError(400, 'No hay campos para actualizar.');

    values.push(mesaId);
    const result = await query(
      `UPDATE mesas SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (result.rows.length === 0) throw new AppError(404, 'Mesa no encontrada.');

    res.json({ ok: true, mesa: result.rows[0] });
  })
);

// POST /api/pisos/mesas/:id/regenerar-qr - Regenerar token QR (Admin)
router.post(
  '/mesas/:id/regenerar-qr',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const mesaId = Number(req.params.id);
    const mesaRes = await query(
      `SELECT m.id, m.numero, p.numero AS piso_numero
       FROM mesas m JOIN pisos p ON p.id = m.piso_id WHERE m.id = $1`,
      [mesaId]
    );
    if (mesaRes.rows.length === 0) throw new AppError(404, 'Mesa no encontrada.');
    const m = mesaRes.rows[0];
    const nuevoToken = `ebs-p${m.piso_numero}-m${String(m.numero).padStart(2, '0')}-${crypto.randomBytes(6).toString('hex')}`;

    const upd = await query(
      `UPDATE mesas SET qr_token = $1 WHERE id = $2 RETURNING *`,
      [nuevoToken, mesaId]
    );
    res.json({ ok: true, mesa: upd.rows[0] });
  })
);

// GET /api/pisos/mesas/:id/qr - Genera imagen QR DataURL lista para mostrar/descargar/imprimir
router.get(
  '/mesas/:id/qr',
  requireStaffAuth,
  requireRoles('ADMIN', 'MOZO', 'CAJA'),
  asyncHandler(async (req, res) => {
    const mesaId = Number(req.params.id);
    const mesaRes = await query(
      `SELECT m.id, m.codigo, m.numero, m.capacidad, m.qr_token,
              p.numero AS piso_numero, p.nombre AS piso_nombre
       FROM mesas m JOIN pisos p ON p.id = m.piso_id
       WHERE m.id = $1`,
      [mesaId]
    );
    if (mesaRes.rows.length === 0) throw new AppError(404, 'Mesa no encontrada.');

    const mesa = mesaRes.rows[0];
    const baseUrl = req.query.baseUrl || env.frontendUrl;
    const url = `${String(baseUrl).replace(/\/$/, '')}/mesa/${mesa.qr_token}`;
    const qrDataUrl = await QRCode.toDataURL(url, {
      width: 360,
      margin: 2,
      color: { dark: '#1c1917', light: '#ffffff' },
    });

    res.json({
      ok: true,
      mesa,
      url,
      qrDataUrl,
    });
  })
);

export default router;
