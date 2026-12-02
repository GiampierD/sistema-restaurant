import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import {
  requireClienteMesaAuth,
  requireStaffAuth,
  requireRoles,
} from '../../middlewares/auth.js';
import { emitToPiso, emitToMesa, emitToSesion } from '../../sockets/index.js';

const router = Router();

// POST /api/alertas/llamar-mozo - Cliente llama al mozo desde su mesa QR
router.post(
  '/llamar-mozo',
  requireClienteMesaAuth,
  asyncHandler(async (req, res) => {
    const { mensaje } = z
      .object({
        mensaje: z.string().max(180).optional().default('El cliente solicita asistencia en la mesa.'),
      })
      .parse(req.body || {});

    const mesa = req.mesaSession;
    const ins = await query(
      `INSERT INTO alertas_mesa (sesion_mesa_id, tipo, mensaje)
       VALUES ($1, 'LLAMAR_MOZO', $2)
       RETURNING *`,
      [mesa.sesion_mesa_id, mensaje.trim() || 'El cliente solicita asistencia en la mesa.']
    );

    const alertaEnriquecida = {
      ...ins.rows[0],
      mesa_id: mesa.mesa_id,
      mesa_codigo: mesa.mesa_codigo,
      piso_numero: mesa.piso_numero,
      piso_nombre: mesa.piso_nombre,
    };

    emitToPiso(mesa.piso_numero, 'alerta:llamar_mozo', alertaEnriquecida);

    res.status(201).json({
      ok: true,
      mensaje: `Avisamos al mozo del Piso ${mesa.piso_numero}. En breve se acercará a tu mesa ${mesa.mesa_codigo}.`,
      alerta: alertaEnriquecida,
    });
  })
);

// GET /api/alertas - Lista alertas pendientes para Mozo/Caja/Admin
router.get(
  '/',
  requireStaffAuth,
  requireRoles('MOZO', 'CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { pisoNumero, estado = 'PENDIENTE' } = req.query;
    const params = [estado];
    const conditions = ['am.estado = $1'];

    if (pisoNumero) {
      params.push(Number(pisoNumero));
      conditions.push(`pi.numero = $${params.length}`);
    }

    const result = await query(
      `SELECT am.*, m.id AS mesa_id, m.codigo AS mesa_codigo,
              pi.numero AS piso_numero, pi.nombre AS piso_nombre
       FROM alertas_mesa am
       JOIN sesiones_mesa sm ON sm.id = am.sesion_mesa_id
       JOIN mesas m ON m.id = sm.mesa_id
       JOIN pisos pi ON pi.id = m.piso_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY am.created_at ASC`,
      params
    );

    res.json({ ok: true, alertas: result.rows });
  })
);

// PATCH /api/alertas/:id/atender - Marca alerta como atendida
router.patch(
  '/:id/atender',
  requireStaffAuth,
  requireRoles('MOZO', 'CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const alertaId = Number(req.params.id);
    const upd = await query(
      `UPDATE alertas_mesa
       SET estado = 'ATENDIDA', atendida_por_usuario_id = $1, atendida_en = NOW()
       WHERE id = $2
       RETURNING *`,
      [req.user.id, alertaId]
    );
    if (upd.rows.length === 0) throw new AppError(404, 'Alerta no encontrada.');

    const infoRes = await query(
      `SELECT m.id AS mesa_id, m.codigo AS mesa_codigo, pi.numero AS piso_numero, sm.id AS sesion_mesa_id
       FROM sesiones_mesa sm
       JOIN mesas m ON m.id = sm.mesa_id
       JOIN pisos pi ON pi.id = m.piso_id
       WHERE sm.id = $1`,
      [upd.rows[0].sesion_mesa_id]
    );

    if (infoRes.rows.length > 0) {
      const info = infoRes.rows[0];
      emitToPiso(info.piso_numero, 'alerta:atendida', { id: alertaId, ...info });
      emitToMesa(info.mesa_id, 'alerta:atendida', {
        id: alertaId,
        mensaje: 'Tu mozo ya está en camino a tu mesa.',
      });
      emitToSesion(info.sesion_mesa_id, 'alerta:atendida', { id: alertaId });
    }

    res.json({ ok: true, alerta: upd.rows[0] });
  })
);

export default router;
