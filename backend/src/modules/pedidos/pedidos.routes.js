import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import {
  requireClienteMesaAuth,
  requireStaffAuth,
  requireRoles,
  requireAnyAuth,
} from '../../middlewares/auth.js';
import {
  crearPedidoPrepago,
  obtenerPedidoCompleto,
  enriquecerPedidos,
} from './pedidos.service.js';
import {
  emitToMesa,
  emitToSesion,
  emitToPiso,
  emitToCocina,
  emitToCaja,
  emitMesaActualizada,
} from '../../sockets/index.js';

const router = Router();

const itemPedidoSchema = z.object({
  plato_id: z.number().int().positive(),
  cantidad: z.number().int().min(1).max(30),
  termino_coccion: z.enum(['INGLES', 'MEDIO', 'TRES_CUARTOS', 'BIEN_COCIDO']).optional().nullable(),
  guarnicion: z.string().max(60).optional().nullable(),
  notas_plato: z.string().max(250).optional().nullable(),
});

const crearPedidoClienteSchema = z.object({
  nombre_cliente_mesa: z.string().max(100).optional().nullable(),
  notas_generales: z.string().max(300).optional().nullable(),
  items: z.array(itemPedidoSchema).min(1, 'Agrega al menos un plato a tu pedido.'),
  metodo_pago: z.enum(['TARJETA', 'YAPE', 'PLIN', 'EFECTIVO', 'POS_MOZO']),
  codigo_operacion: z.string().max(60).optional().nullable(),
  tipo_comprobante: z.enum(['BOLETA', 'FACTURA']).default('BOLETA'),
  cliente_doc: z.string().max(15).optional().default(''),
  cliente_nombre: z.string().max(150).optional().default(''),
  cliente_direccion: z.string().max(200).optional().default(''),
});

const crearPedidoAsistidoSchema = crearPedidoClienteSchema.extend({
  mesa_id: z.number().int().positive(),
  confirmar_pago_inmediato: z.boolean().default(false),
  monto_recibido: z.number().positive().optional().nullable(),
});

// POST /api/pedidos/cliente - Cliente QR crea su pedido con selección de pago y Boleta/Factura
router.post(
  '/cliente',
  requireClienteMesaAuth,
  asyncHandler(async (req, res) => {
    const data = crearPedidoClienteSchema.parse(req.body);

    const pedido = await crearPedidoPrepago({
      sesionMesaId: req.mesaSession.sesion_mesa_id,
      creadoPorUsuarioId: null,
      nombreClienteMesa: data.nombre_cliente_mesa,
      notasGenerales: data.notas_generales,
      items: data.items,
      metodoPago: data.metodo_pago,
      codigoOperacion: data.codigo_operacion,
      tipoComprobante: data.tipo_comprobante,
      clienteDoc: data.cliente_doc,
      clienteNombre: data.cliente_nombre,
      clienteDireccion: data.cliente_direccion,
      confirmarPagoInmediato: false,
    });

    res.status(201).json({ ok: true, pedido });
  })
);

// GET /api/pedidos/cliente/mis-pedidos - Seguimiento en vivo de todos los pedidos de la mesa del cliente
router.get(
  '/cliente/mis-pedidos',
  requireClienteMesaAuth,
  asyncHandler(async (req, res) => {
    const rowsRes = await query(
      `SELECT * FROM v_pedidos_resumen
       WHERE sesion_mesa_id = $1
       ORDER BY created_at DESC`,
      [req.mesaSession.sesion_mesa_id]
    );
    const pedidos = await enriquecerPedidos(rowsRes.rows);
    res.json({ ok: true, mesa: req.mesaSession, pedidos });
  })
);

// POST /api/pedidos/asistido - Mozo, Caja o Admin toma pedido asistido en mesa
router.post(
  '/asistido',
  requireStaffAuth,
  requireRoles('MOZO', 'CAJA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const data = crearPedidoAsistidoSchema.parse(req.body);

    // Asegurar sesión abierta en la mesa
    const sesionRes = await query(
      `SELECT id FROM sesiones_mesa WHERE mesa_id = $1 AND estado = 'ABIERTA'`,
      [data.mesa_id]
    );
    let sesionMesaId = sesionRes.rows[0]?.id;
    if (!sesionMesaId) {
      const mesaRes = await query(`SELECT codigo FROM mesas WHERE id = $1`, [data.mesa_id]);
      if (mesaRes.rows.length === 0) throw new AppError(404, 'Mesa no encontrada.');
      const codigoSesion = `SES-${mesaRes.rows[0].codigo}-${Date.now().toString(36).toUpperCase()}`;
      const ins = await query(
        `INSERT INTO sesiones_mesa (mesa_id, codigo_sesion, estado) VALUES ($1, $2, 'ABIERTA') RETURNING id`,
        [data.mesa_id, codigoSesion]
      );
      await query(`UPDATE mesas SET estado = 'OCUPADA' WHERE id = $1`, [data.mesa_id]);
      sesionMesaId = ins.rows[0].id;
    }

    const pedido = await crearPedidoPrepago({
      sesionMesaId,
      creadoPorUsuarioId: req.user.id,
      nombreClienteMesa: data.nombre_cliente_mesa,
      notasGenerales: data.notas_generales,
      items: data.items,
      metodoPago: data.metodo_pago,
      codigoOperacion: data.codigo_operacion,
      montoRecibido: data.monto_recibido,
      tipoComprobante: data.tipo_comprobante,
      clienteDoc: data.cliente_doc,
      clienteNombre: data.cliente_nombre,
      clienteDireccion: data.cliente_direccion,
      confirmarPagoInmediato: data.confirmar_pago_inmediato,
    });

    res.status(201).json({ ok: true, pedido });
  })
);

// GET /api/pedidos/cocina - Tablero KDS (SOLO pedidos PAGADOS en adelante; bebidas integradas)
router.get(
  '/cocina',
  requireStaffAuth,
  requireRoles('COCINA', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    const rowsRes = await query(
      `SELECT * FROM v_pedidos_resumen
       WHERE estado IN ('PAGADO', 'EN_PREPARACION')
          OR (estado = 'LISTO' AND listo_en >= NOW() - INTERVAL '2 hours')
       ORDER BY
         CASE estado
           WHEN 'PAGADO' THEN 1
           WHEN 'EN_PREPARACION' THEN 2
           WHEN 'LISTO' THEN 3
         END ASC,
         COALESCE(pagado_en, created_at) ASC`
    );
    const pedidos = await enriquecerPedidos(rowsRes.rows);
    res.json({ ok: true, pedidos });
  })
);

// PATCH /api/pedidos/:id/estado-cocina - Cocina cambia PAGADO -> EN_PREPARACION -> LISTO
router.patch(
  '/:id/estado-cocina',
  requireStaffAuth,
  requireRoles('COCINA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);
    const { estado } = z.object({ estado: z.enum(['EN_PREPARACION', 'LISTO']) }).parse(req.body);

    const resultado = await withTransaction(async (client) => {
      const curRes = await client.query(
        `SELECT p.id, p.codigo, p.estado, p.sesion_mesa_id,
                m.id AS mesa_id, m.codigo AS mesa_codigo, pi.numero AS piso_numero
         FROM pedidos p
         JOIN sesiones_mesa sm ON sm.id = p.sesion_mesa_id
         JOIN mesas m ON m.id = sm.mesa_id
         JOIN pisos pi ON pi.id = m.piso_id
         WHERE p.id = $1 FOR UPDATE OF p`,
        [pedidoId]
      );
      if (curRes.rows.length === 0) throw new AppError(404, 'Pedido no encontrado.');
      const ped = curRes.rows[0];

      if (estado === 'EN_PREPARACION' && ped.estado !== 'PAGADO') {
        throw new AppError(400, `Solo pedidos PAGADOS pueden pasar a EN_PREPARACION (estado actual: ${ped.estado}).`);
      }
      if (estado === 'LISTO' && !['PAGADO', 'EN_PREPARACION'].includes(ped.estado)) {
        throw new AppError(400, `No se puede marcar como LISTO un pedido en estado ${ped.estado}.`);
      }

      if (estado === 'EN_PREPARACION') {
        await client.query(
          `UPDATE pedidos SET estado = 'EN_PREPARACION', en_preparacion_en = NOW() WHERE id = $1`,
          [pedidoId]
        );
      } else {
        await client.query(
          `UPDATE pedidos
           SET estado = 'LISTO',
               en_preparacion_en = COALESCE(en_preparacion_en, NOW()),
               listo_en = NOW()
           WHERE id = $1`,
          [pedidoId]
        );
        await client.query(
          `INSERT INTO alertas_mesa (sesion_mesa_id, tipo, mensaje)
           VALUES ($1, 'PEDIDO_LISTO', $2)`,
          [ped.sesion_mesa_id, `Pedido ${ped.codigo} listo en cocina para ${ped.mesa_codigo}`]
        );
      }

      const pedidoCompleto = await obtenerPedidoCompleto(pedidoId, client);
      return { pedidoCompleto, ped };
    });

    const { pedidoCompleto, ped } = resultado;
    emitToMesa(ped.mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
    emitToSesion(ped.sesion_mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
    emitToCocina('pedido:estado_actualizado', pedidoCompleto);

    if (estado === 'LISTO') {
      emitToPiso(ped.piso_numero, 'pedido:listo', pedidoCompleto);
    } else {
      emitToPiso(ped.piso_numero, 'pedido:estado_actualizado', pedidoCompleto);
    }
    emitMesaActualizada(ped.piso_numero, {
      mesa_id: ped.mesa_id,
      mesa_codigo: ped.mesa_codigo,
      piso_numero: ped.piso_numero,
      estado: 'OCUPADA',
    });

    res.json({ ok: true, pedido: pedidoCompleto });
  })
);

// GET /api/pedidos/mozo - Pedidos activos por piso(s) para el Mozo
router.get(
  '/mozo',
  requireStaffAuth,
  requireRoles('MOZO', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { pisoNumero } = req.query;
    const params = [];
    const conditions = [
      `(estado IN ('PENDIENTE_PAGO', 'POR_VALIDAR_PAGO', 'PAGADO', 'EN_PREPARACION', 'LISTO')
        OR (estado = 'ENTREGADO' AND entregado_en >= NOW() - INTERVAL '3 hours'))`,
    ];

    if (pisoNumero) {
      params.push(Number(pisoNumero));
      conditions.push(`piso_numero = $${params.length}`);
    }

    const rowsRes = await query(
      `SELECT * FROM v_pedidos_resumen
       WHERE ${conditions.join(' AND ')}
       ORDER BY
         CASE estado
           WHEN 'LISTO' THEN 1
           WHEN 'PENDIENTE_PAGO' THEN 2
           WHEN 'POR_VALIDAR_PAGO' THEN 3
           WHEN 'EN_PREPARACION' THEN 4
           WHEN 'PAGADO' THEN 5
           ELSE 6
         END ASC,
         created_at DESC`,
      params
    );

    const pedidos = await enriquecerPedidos(rowsRes.rows);
    res.json({ ok: true, pedidos });
  })
);

// PATCH /api/pedidos/:id/entregar - Mozo marca pedido LISTO como ENTREGADO en mesa
router.patch(
  '/:id/entregar',
  requireStaffAuth,
  requireRoles('MOZO', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);

    const resultado = await withTransaction(async (client) => {
      const curRes = await client.query(
        `SELECT p.id, p.codigo, p.estado, p.sesion_mesa_id,
                m.id AS mesa_id, m.codigo AS mesa_codigo, pi.numero AS piso_numero
         FROM pedidos p
         JOIN sesiones_mesa sm ON sm.id = p.sesion_mesa_id
         JOIN mesas m ON m.id = sm.mesa_id
         JOIN pisos pi ON pi.id = m.piso_id
         WHERE p.id = $1 FOR UPDATE OF p`,
        [pedidoId]
      );
      if (curRes.rows.length === 0) throw new AppError(404, 'Pedido no encontrado.');
      const ped = curRes.rows[0];
      if (ped.estado !== 'LISTO') {
        throw new AppError(400, `Solo pedidos en estado LISTO pueden marcarse como ENTREGADO.`);
      }

      await client.query(
        `UPDATE pedidos
         SET estado = 'ENTREGADO', entregado_en = NOW(), entregado_por_usuario_id = $1
         WHERE id = $2`,
        [req.user.id, pedidoId]
      );
      await client.query(
        `UPDATE alertas_mesa
         SET estado = 'ATENDIDA', atendida_por_usuario_id = $1, atendida_en = NOW()
         WHERE sesion_mesa_id = $2 AND tipo = 'PEDIDO_LISTO' AND estado = 'PENDIENTE'`,
        [req.user.id, ped.sesion_mesa_id]
      );

      const pedidoCompleto = await obtenerPedidoCompleto(pedidoId, client);
      return { pedidoCompleto, ped };
    });

    const { pedidoCompleto, ped } = resultado;
    emitToMesa(ped.mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
    emitToSesion(ped.sesion_mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
    emitToPiso(ped.piso_numero, 'pedido:estado_actualizado', pedidoCompleto);
    emitToCocina('pedido:estado_actualizado', pedidoCompleto);
    emitMesaActualizada(ped.piso_numero, {
      mesa_id: ped.mesa_id,
      mesa_codigo: ped.mesa_codigo,
      piso_numero: ped.piso_numero,
      estado: 'OCUPADA',
    });

    res.json({ ok: true, pedido: pedidoCompleto });
  })
);

// PATCH /api/pedidos/:id/cancelar - Caja o Admin anula pedido impago (anti-spam / abandono)
router.patch(
  '/:id/cancelar',
  requireStaffAuth,
  requireRoles('CAJA', 'ADMIN', 'MOZO'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);

    const resultado = await withTransaction(async (client) => {
      const curRes = await client.query(
        `SELECT p.id, p.codigo, p.estado, p.sesion_mesa_id,
                m.id AS mesa_id, m.codigo AS mesa_codigo, pi.numero AS piso_numero
         FROM pedidos p
         JOIN sesiones_mesa sm ON sm.id = p.sesion_mesa_id
         JOIN mesas m ON m.id = sm.mesa_id
         JOIN pisos pi ON pi.id = m.piso_id
         WHERE p.id = $1 FOR UPDATE OF p`,
        [pedidoId]
      );
      if (curRes.rows.length === 0) throw new AppError(404, 'Pedido no encontrado.');
      const ped = curRes.rows[0];
      if (!['PENDIENTE_PAGO', 'POR_VALIDAR_PAGO'].includes(ped.estado)) {
        throw new AppError(400, 'Solo se pueden cancelar pedidos pendientes de pago o validación.');
      }

      await client.query(`UPDATE pedidos SET estado = 'CANCELADO' WHERE id = $1`, [pedidoId]);
      await client.query(`UPDATE pagos SET estado = 'RECHAZADO' WHERE pedido_id = $1`, [pedidoId]);
      await client.query(
        `UPDATE alertas_mesa
         SET estado = 'ATENDIDA', atendida_por_usuario_id = $1, atendida_en = NOW()
         WHERE sesion_mesa_id = $2 AND tipo = 'COBRO_EN_MESA' AND estado = 'PENDIENTE'`,
        [req.user.id, ped.sesion_mesa_id]
      );

      const pedidoCompleto = await obtenerPedidoCompleto(pedidoId, client);
      return { pedidoCompleto, ped };
    });

    const { pedidoCompleto, ped } = resultado;
    emitToMesa(ped.mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
    emitToSesion(ped.sesion_mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
    emitToCaja('pedido:cancelado', pedidoCompleto);
    emitToPiso(ped.piso_numero, 'pedido:estado_actualizado', pedidoCompleto);
    emitMesaActualizada(ped.piso_numero, {
      mesa_id: ped.mesa_id,
      mesa_codigo: ped.mesa_codigo,
      piso_numero: ped.piso_numero,
      estado: 'OCUPADA',
    });

    res.json({ ok: true, pedido: pedidoCompleto });
  })
);

// GET /api/pedidos/:id - Detalle de pedido (Staff o Cliente propietario)
router.get(
  '/:id',
  requireAnyAuth,
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);
    const pedido = await obtenerPedidoCompleto(pedidoId);
    if (!pedido) throw new AppError(404, 'Pedido no encontrado.');

    if (
      req.authType === 'CLIENTE_MESA' &&
      pedido.sesion_mesa_id !== req.mesaSession.sesion_mesa_id
    ) {
      throw new AppError(403, 'No tienes permiso para ver este pedido.');
    }
    res.json({ ok: true, pedido });
  })
);

export default router;
