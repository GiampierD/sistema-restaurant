import { Router } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import { requireStaffAuth, requireRoles, requireAnyAuth } from '../../middlewares/auth.js';
import { confirmarPagoPedido, enriquecerPedidos } from '../pedidos/pedidos.service.js';

const router = Router();

// GET /api/pagos/qr-billetera - Genera un QR limpio para pagos Yape/Plin del restaurante
router.get(
  '/qr-billetera',
  asyncHandler(async (req, res) => {
    const metodo = String(req.query.metodo || 'YAPE').toUpperCase() === 'PLIN' ? 'PLIN' : 'YAPE';
    const monto = Number(req.query.monto || 0);
    const numero = env.restaurant.yapePlinNumber || '987 654 321';
    const titular = env.restaurant.yapePlinOwner || env.restaurant.name;
    const payload = [
      `${metodo} · ${titular}`,
      `CELULAR: ${numero.replace(/\s+/g, '')}`,
      monto > 0 ? `MONTO: S/ ${monto.toFixed(2)}` : null,
      `COMERCIO: ${env.restaurant.name}`,
    ]
      .filter(Boolean)
      .join(' | ');

    const qrDataUrl = await QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: {
        dark: metodo === 'PLIN' ? '#0F5C5C' : '#4C1E59',
        light: '#FFFFFF',
      },
    });

    res.json({
      ok: true,
      metodo,
      numero,
      titular,
      qr_data_url: qrDataUrl,
    });
  })
);

// GET /api/pagos/turno-actual - Estado del turno de caja abierto y resumen por método de pago
router.get(
  '/turno-actual',
  requireStaffAuth,
  requireRoles('CAJA', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    const turnoRes = await query(
      `SELECT tc.*, u.nombre_completo AS cajero_nombre
       FROM turnos_caja tc
       JOIN usuarios u ON u.id = tc.usuario_id
       WHERE tc.estado = 'ABIERTO'
       ORDER BY tc.abierto_en DESC
       LIMIT 1`
    );

    if (turnoRes.rows.length === 0) {
      const ultimos = await query(
        `SELECT tc.*, u.nombre_completo AS cajero_nombre
         FROM turnos_caja tc
         JOIN usuarios u ON u.id = tc.usuario_id
         ORDER BY tc.abierto_en DESC
         LIMIT 5`
      );
      return res.json({ ok: true, turno: null, resumen: null, historial: ultimos.rows });
    }

    const turno = turnoRes.rows[0];
    const [porMetodoRes, compRes] = await Promise.all([
      query(
        `SELECT metodo_pago, COUNT(*)::int AS cantidad, COALESCE(SUM(monto), 0) AS total
         FROM pagos
         WHERE turno_caja_id = $1 AND estado = 'CONFIRMADO'
         GROUP BY metodo_pago
         ORDER BY total DESC`,
        [turno.id]
      ),
      query(
        `SELECT sc.tipo, COUNT(*)::int AS cantidad, COALESCE(SUM(c.total), 0) AS total,
                COALESCE(SUM(c.igv), 0) AS igv
         FROM comprobantes c
         JOIN series_comprobantes sc ON sc.id = c.serie_id
         JOIN pagos pg ON pg.id = c.pago_id
         WHERE pg.turno_caja_id = $1
         GROUP BY sc.tipo`,
        [turno.id]
      ),
    ]);

    const totalCobrado = porMetodoRes.rows.reduce((acc, r) => acc + Number(r.total), 0);
    const totalEfectivo = porMetodoRes.rows
      .filter((r) => r.metodo_pago === 'EFECTIVO')
      .reduce((acc, r) => acc + Number(r.total), 0);

    res.json({
      ok: true,
      turno,
      resumen: {
        total_cobrado: Number(totalCobrado.toFixed(2)),
        total_efectivo: Number(totalEfectivo.toFixed(2)),
        efectivo_esperado_en_caja: Number((Number(turno.monto_inicial) + totalEfectivo).toFixed(2)),
        por_metodo: porMetodoRes.rows,
        por_comprobante: compRes.rows,
      },
    });
  })
);

// POST /api/pagos/turno/abrir - Abrir turno de caja
router.post(
  '/turno/abrir',
  requireStaffAuth,
  requireRoles('CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { monto_inicial, observaciones } = z
      .object({
        monto_inicial: z.number().min(0).default(0),
        observaciones: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const abierto = await query(`SELECT id FROM turnos_caja WHERE estado = 'ABIERTO' LIMIT 1`);
    if (abierto.rows.length > 0) {
      throw new AppError(400, 'Ya existe un turno de caja abierto. Ciérralo antes de abrir uno nuevo.');
    }

    const ins = await query(
      `INSERT INTO turnos_caja (usuario_id, monto_inicial, observaciones, estado)
       VALUES ($1, $2, $3, 'ABIERTO') RETURNING *`,
      [req.user.id, monto_inicial, observaciones || null]
    );

    res.status(201).json({ ok: true, turno: ins.rows[0] });
  })
);

// POST /api/pagos/turno/cerrar - Cerrar turno de caja con arqueo
router.post(
  '/turno/cerrar',
  requireStaffAuth,
  requireRoles('CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { monto_final_real, observaciones } = z
      .object({
        monto_final_real: z.number().min(0),
        observaciones: z.string().max(400).optional().nullable(),
      })
      .parse(req.body);

    const turnoCerrado = await withTransaction(async (client) => {
      const tRes = await client.query(
        `SELECT * FROM turnos_caja WHERE estado = 'ABIERTO' ORDER BY abierto_en DESC LIMIT 1 FOR UPDATE`
      );
      if (tRes.rows.length === 0) {
        throw new AppError(400, 'No hay ningún turno de caja abierto.');
      }
      const turno = tRes.rows[0];

      const efRes = await client.query(
        `SELECT COALESCE(SUM(monto), 0) AS total_efectivo
         FROM pagos
         WHERE turno_caja_id = $1 AND estado = 'CONFIRMADO' AND metodo_pago = 'EFECTIVO'`,
        [turno.id]
      );
      const esperado = Number(
        (Number(turno.monto_inicial) + Number(efRes.rows[0].total_efectivo)).toFixed(2)
      );

      const upd = await client.query(
        `UPDATE turnos_caja
         SET estado = 'CERRADO',
             monto_final_esperado = $1,
             monto_final_real = $2,
             observaciones = COALESCE($3, observaciones),
             cerrado_en = NOW()
         WHERE id = $4
         RETURNING *`,
        [esperado, monto_final_real, observaciones || null, turno.id]
      );
      return upd.rows[0];
    });

    res.json({ ok: true, turno: turnoCerrado });
  })
);

// GET /api/pagos/pendientes - Pedidos pendientes de cobro o por validar (Yape/Plin/Efectivo)
router.get(
  '/pendientes',
  requireStaffAuth,
  requireRoles('CAJA', 'MOZO', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { pisoNumero } = req.query;
    const params = [];
    const conditions = [`estado IN ('POR_VALIDAR_PAGO', 'PENDIENTE_PAGO')`];

    if (pisoNumero) {
      params.push(Number(pisoNumero));
      conditions.push(`piso_numero = $${params.length}`);
    }

    const rowsRes = await query(
      `SELECT * FROM v_pedidos_resumen
       WHERE ${conditions.join(' AND ')}
       ORDER BY
         CASE estado WHEN 'POR_VALIDAR_PAGO' THEN 1 ELSE 2 END ASC,
         created_at ASC`,
      params
    );

    const pedidos = await enriquecerPedidos(rowsRes.rows);
    res.json({ ok: true, pedidos });
  })
);

// POST /api/pagos/confirmar/:pedidoId - Confirma pago, emite Boleta/Factura y envía a Cocina
router.post(
  '/confirmar/:pedidoId',
  requireStaffAuth,
  requireRoles('CAJA', 'MOZO', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.pedidoId);
    const body = z
      .object({
        monto_recibido: z.number().positive().optional().nullable(),
        metodo_pago: z.enum(['TARJETA', 'YAPE', 'PLIN', 'EFECTIVO', 'POS_MOZO']).optional().nullable(),
        codigo_operacion: z.string().max(60).optional().nullable(),
      })
      .parse(req.body || {});

    const pedido = await confirmarPagoPedido({
      pedidoId,
      usuarioId: req.user.id,
      montoRecibido: body.monto_recibido ?? null,
      metodoPagoOverride: body.metodo_pago ?? null,
      codigoOperacion: body.codigo_operacion ?? null,
    });

    res.json({
      ok: true,
      mensaje: `Pago confirmado. Comprobante ${pedido.comprobante?.numero_completo || ''} emitido y pedido enviado a Cocina.`,
      pedido,
    });
  })
);

// GET /api/pagos/comprobantes - Historial de Boletas y Facturas emitidas
router.get(
  '/comprobantes',
  requireStaffAuth,
  requireRoles('CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { tipo, q, limit = 50 } = req.query;
    const params = [];
    const conditions = [];

    if (tipo && ['BOLETA', 'FACTURA'].includes(String(tipo).toUpperCase())) {
      params.push(String(tipo).toUpperCase());
      conditions.push(`tipo_comprobante = $${params.length}`);
    }
    if (q && String(q).trim()) {
      params.push(`%${String(q).trim()}%`);
      conditions.push(
        `(numero_completo ILIKE $${params.length}
          OR cliente_num_doc ILIKE $${params.length}
          OR cliente_nombre ILIKE $${params.length}
          OR pedido_codigo ILIKE $${params.length})`
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(Math.min(Number(limit) || 50, 200));

    const result = await query(
      `SELECT * FROM v_comprobantes_completos
       ${where}
       ORDER BY emitido_en DESC
       LIMIT $${params.length}`,
      params
    );

    res.json({
      ok: true,
      comprobantes: result.rows,
      restaurante: env.restaurant,
    });
  })
);

// GET /api/pagos/comprobantes/:id - Detalle completo de una Boleta o Factura (para impresión)
router.get(
  '/comprobantes/:id',
  requireAnyAuth,
  asyncHandler(async (req, res) => {
    const comprobanteId = Number(req.params.id);
    const compRes = await query(
      `SELECT vc.*, p.sesion_mesa_id
       FROM v_comprobantes_completos vc
       JOIN pedidos p ON p.id = vc.pedido_id
       WHERE vc.comprobante_id = $1`,
      [comprobanteId]
    );
    if (compRes.rows.length === 0) throw new AppError(404, 'Comprobante no encontrado.');

    const comp = compRes.rows[0];
    if (
      req.authType === 'CLIENTE_MESA' &&
      comp.sesion_mesa_id !== req.mesaSession.sesion_mesa_id
    ) {
      throw new AppError(403, 'No tienes permiso para acceder a este comprobante.');
    }

    const itemsRes = await query(
      `SELECT dp.id, pl.nombre AS plato_nombre, dp.cantidad, dp.precio_unitario, dp.subtotal,
              dp.termino_coccion, dp.guarnicion, dp.notas_plato
       FROM detalle_pedidos dp
       JOIN platos pl ON pl.id = dp.plato_id
       WHERE dp.pedido_id = $1
       ORDER BY dp.id ASC`,
      [comp.pedido_id]
    );

    res.json({
      ok: true,
      comprobante: {
        ...comp,
        items: itemsRes.rows,
        restaurante: env.restaurant,
      },
    });
  })
);

export default router;
