import crypto from 'crypto';
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';
import {
  validarDatosFiscales,
  upsertClienteFiscal,
  emitirComprobanteTx,
} from '../../utils/fiscal.js';
import {
  emitToMesa,
  emitToSesion,
  emitToCocina,
  emitToCaja,
  emitToPiso,
  emitMesaActualizada,
} from '../../sockets/index.js';

/**
 * Obtiene un pedido enriquecido con sus ítems, pago y comprobante (si ya fue emitido).
 */
export async function obtenerPedidoCompleto(pedidoId, dbClient = null) {
  const exec = dbClient ? (t, p) => dbClient.query(t, p) : (t, p) => query(t, p);

  const resumenRes = await exec(`SELECT * FROM v_pedidos_resumen WHERE id = $1`, [pedidoId]);
  if (resumenRes.rows.length === 0) return null;
  const pedido = resumenRes.rows[0];

  const itemsRes = await exec(
    `SELECT dp.id, dp.plato_id, pl.nombre AS plato_nombre, cat.nombre AS categoria_nombre,
            cat.tipo_area, pl.tiempo_prep_min, pl.imagen_url,
            dp.cantidad, dp.precio_unitario, dp.subtotal,
            dp.termino_coccion, dp.guarnicion, dp.notas_plato
     FROM detalle_pedidos dp
     JOIN platos pl ON pl.id = dp.plato_id
     JOIN categorias cat ON cat.id = pl.categoria_id
     WHERE dp.pedido_id = $1
     ORDER BY dp.id ASC`,
    [pedidoId]
  );

  let comprobante = null;
  if (pedido.comprobante_id) {
    const compRes = await exec(
      `SELECT * FROM v_comprobantes_completos WHERE comprobante_id = $1`,
      [pedido.comprobante_id]
    );
    if (compRes.rows.length > 0) {
      comprobante = {
        ...compRes.rows[0],
        restaurante: env.restaurant,
      };
    }
  }

  return {
    ...pedido,
    tiempo_estimado_min: itemsRes.rows.reduce(
      (max, it) => Math.max(max, Number(it.tiempo_prep_min || 10)),
      10
    ),
    items: itemsRes.rows,
    comprobante,
  };
}

/**
 * Obtiene una lista de pedidos completos para varios IDs eficientemente.
 */
export async function enriquecerPedidos(pedidosRows) {
  if (!pedidosRows.length) return [];
  const ids = pedidosRows.map((p) => p.id);

  const itemsRes = await query(
    `SELECT dp.id, dp.pedido_id, dp.plato_id, pl.nombre AS plato_nombre,
            cat.nombre AS categoria_nombre, cat.tipo_area, pl.tiempo_prep_min,
            dp.cantidad, dp.precio_unitario, dp.subtotal,
            dp.termino_coccion, dp.guarnicion, dp.notas_plato
     FROM detalle_pedidos dp
     JOIN platos pl ON pl.id = dp.plato_id
     JOIN categorias cat ON cat.id = pl.categoria_id
     WHERE dp.pedido_id = ANY($1::int[])
     ORDER BY dp.id ASC`,
    [ids]
  );

  const itemsByPedido = new Map();
  for (const row of itemsRes.rows) {
    if (!itemsByPedido.has(row.pedido_id)) itemsByPedido.set(row.pedido_id, []);
    itemsByPedido.get(row.pedido_id).push(row);
  }

  const compIds = pedidosRows.map((p) => p.comprobante_id).filter(Boolean);
  const compsById = new Map();
  if (compIds.length > 0) {
    const compRes = await query(
      `SELECT * FROM v_comprobantes_completos WHERE comprobante_id = ANY($1::int[])`,
      [compIds]
    );
    for (const c of compRes.rows) {
      compsById.set(c.comprobante_id, { ...c, restaurante: env.restaurant });
    }
  }

  return pedidosRows.map((p) => {
    const items = itemsByPedido.get(p.id) || [];
    return {
      ...p,
      tiempo_estimado_min: items.reduce((m, it) => Math.max(m, Number(it.tiempo_prep_min || 10)), 10),
      items,
      comprobante: p.comprobante_id ? compsById.get(p.comprobante_id) || null : null,
    };
  });
}

function generarCodigoPedido() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PED-${y}${m}${d}-${rand}`;
}

/**
 * Crea un pedido con su registro de pago prepago dentro de una transacción ACID.
 * Solo si el pago se confirma inmediatamente (Tarjeta simulada o cobro directo por staff)
 * se emite comprobante y se envía a Cocina.
 */
export async function crearPedidoPrepago({
  sesionMesaId,
  creadoPorUsuarioId = null,
  nombreClienteMesa = null,
  notasGenerales = null,
  items,
  metodoPago,
  codigoOperacion = null,
  montoRecibido = null,
  tipoComprobante = 'BOLETA',
  clienteDoc = '',
  clienteNombre = '',
  clienteDireccion = '',
  confirmarPagoInmediato = false,
}) {
  if (!items || items.length === 0) {
    throw new AppError(400, 'El pedido debe incluir al menos un plato o bebida.');
  }

  const resultado = await withTransaction(async (client) => {
    // 1. Validar sesión de mesa abierta
    const sesionRes = await client.query(
      `SELECT sm.id AS sesion_mesa_id, sm.estado, m.id AS mesa_id, m.codigo AS mesa_codigo,
              p.id AS piso_id, p.numero AS piso_numero
       FROM sesiones_mesa sm
       JOIN mesas m ON m.id = sm.mesa_id
       JOIN pisos p ON p.id = m.piso_id
       WHERE sm.id = $1
       FOR UPDATE OF sm`,
      [sesionMesaId]
    );
    if (sesionRes.rows.length === 0 || sesionRes.rows[0].estado !== 'ABIERTA') {
      throw new AppError(400, 'La sesión de mesa no está abierta.');
    }
    const mesaInfo = sesionRes.rows[0];

    // 2. Consultar precios y disponibilidad reales en PostgreSQL
    const platoIds = [...new Set(items.map((i) => i.plato_id))];
    const platosRes = await client.query(
      `SELECT id, nombre, precio, disponible, activo FROM platos WHERE id = ANY($1::int[])`,
      [platoIds]
    );
    const platosMap = new Map(platosRes.rows.map((p) => [p.id, p]));

    let totalCalculado = 0;
    const detallesPreparados = items.map((item) => {
      const plato = platosMap.get(item.plato_id);
      if (!plato || !plato.activo) {
        throw new AppError(404, `Uno de los platos seleccionados ya no existe en la carta.`);
      }
      if (!plato.disponible) {
        throw new AppError(409, `El plato "${plato.nombre}" se agotó. Retíralo de tu carrito para continuar.`);
      }
      const subtotal = Number((plato.precio * item.cantidad).toFixed(2));
      totalCalculado = Number((totalCalculado + subtotal).toFixed(2));
      return {
        plato_id: plato.id,
        cantidad: item.cantidad,
        precio_unitario: plato.precio,
        termino_coccion: item.termino_coccion || null,
        guarnicion: item.guarnicion?.trim() || null,
        notas_plato: item.notas_plato?.trim() || null,
      };
    });

    // 3. Validar datos fiscales (Boleta / Factura + regla S/ 700 + RUC 11 dígitos)
    const datosFiscales = validarDatosFiscales({
      tipoComprobante,
      clienteDoc,
      clienteNombre,
      clienteDireccion,
      total: totalCalculado,
    });
    const clienteFiscalId = await upsertClienteFiscal(client, datosFiscales);

    // 4. Determinar flujo prepago según método elegido
    const metodo = metodoPago.toUpperCase();
    let estadoPedido = 'PENDIENTE_PAGO';
    let estadoPago = 'PENDIENTE';
    let esPagoInmediato = false;
    let opCode = codigoOperacion?.trim() || null;

    if (metodo === 'TARJETA' || confirmarPagoInmediato) {
      esPagoInmediato = true;
      estadoPedido = 'PAGADO';
      estadoPago = 'CONFIRMADO';
      if (metodo === 'TARJETA' && !opCode) {
        opCode = `VISA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      }
    } else if (metodo === 'YAPE' || metodo === 'PLIN') {
      if (!opCode || opCode.length < 4) {
        throw new AppError(
          400,
          `Ingresa el número o código de operación de ${metodo} (mínimo 4 caracteres) para que Caja lo valide.`
        );
      }
      estadoPedido = 'POR_VALIDAR_PAGO';
      estadoPago = 'POR_VALIDAR';
    }

    // Buscar turno de caja abierto (si existe) para enlazar el pago
    const turnoRes = await client.query(
      `SELECT id FROM turnos_caja WHERE estado = 'ABIERTO' ORDER BY abierto_en DESC LIMIT 1`
    );
    const turnoCajaId = turnoRes.rows[0]?.id || null;

    // 5. Insertar pedido
    const codigoPedido = generarCodigoPedido();
    const pedidoIns = await client.query(
      `INSERT INTO pedidos
       (codigo, sesion_mesa_id, creado_por_usuario_id, nombre_cliente_mesa, estado, notas_generales, total, pagado_en)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        codigoPedido,
        sesionMesaId,
        creadoPorUsuarioId,
        nombreClienteMesa?.trim() || null,
        estadoPedido,
        notasGenerales?.trim() || null,
        totalCalculado,
        esPagoInmediato ? new Date() : null,
      ]
    );
    const pedidoId = pedidoIns.rows[0].id;

    // 6. Insertar detalle de pedido con precio histórico
    for (const det of detallesPreparados) {
      await client.query(
        `INSERT INTO detalle_pedidos
         (pedido_id, plato_id, cantidad, precio_unitario, termino_coccion, guarnicion, notas_plato)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          pedidoId,
          det.plato_id,
          det.cantidad,
          det.precio_unitario,
          det.termino_coccion,
          det.guarnicion,
          det.notas_plato,
        ]
      );
    }

    // 7. Insertar registro de pago
    const recibidoNum =
      montoRecibido !== null && montoRecibido !== undefined ? Number(montoRecibido) : null;
    let vuelto = 0;
    if (recibidoNum !== null) {
      if (recibidoNum < totalCalculado) {
        throw new AppError(400, 'El monto recibido no puede ser menor al total del pedido.');
      }
      vuelto = Number((recibidoNum - totalCalculado).toFixed(2));
    }

    const pagoIns = await client.query(
      `INSERT INTO pagos
       (pedido_id, turno_caja_id, confirmado_por_usuario_id, cliente_fiscal_id,
        tipo_comprobante_solicitado, metodo_pago, estado, monto, monto_recibido, vuelto, codigo_operacion, pagado_en)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id`,
      [
        pedidoId,
        esPagoInmediato ? turnoCajaId : null,
        confirmarPagoInmediato ? creadoPorUsuarioId : null,
        clienteFiscalId,
        datosFiscales.tipoComprobante,
        metodo,
        estadoPago,
        totalCalculado,
        recibidoNum,
        vuelto,
        opCode,
        esPagoInmediato ? new Date() : null,
      ]
    );
    const pagoId = pagoIns.rows[0].id;

    // 8. Si el pago es inmediato, emitir Boleta/Factura de inmediato dentro de la misma transacción
    if (esPagoInmediato) {
      await emitirComprobanteTx(client, {
        pagoId,
        tipoComprobante: datosFiscales.tipoComprobante,
        total: totalCalculado,
      });
    }

    // 9. Si el cliente eligió Efectivo o POS Mozo, crear alerta de cobro para el Mozo del piso
    let alertaCobro = null;
    if (estadoPedido === 'PENDIENTE_PAGO') {
      const alIns = await client.query(
        `INSERT INTO alertas_mesa (sesion_mesa_id, tipo, mensaje)
         VALUES ($1, 'COBRO_EN_MESA', $2) RETURNING *`,
        [
          sesionMesaId,
          `Cobro pendiente (${metodo}) por S/ ${totalCalculado.toFixed(2)} - Pedido ${codigoPedido}`,
        ]
      );
      alertaCobro = alIns.rows[0];
    }

    const pedidoCompleto = await obtenerPedidoCompleto(pedidoId, client);
    return { pedidoCompleto, mesaInfo, alertaCobro, esPagoInmediato };
  });

  // 10. Notificaciones en tiempo real (Socket.io)
  const { pedidoCompleto, mesaInfo, alertaCobro, esPagoInmediato } = resultado;

  emitToMesa(mesaInfo.mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
  emitToSesion(mesaInfo.sesion_mesa_id, 'pedido:estado_actualizado', pedidoCompleto);

  if (esPagoInmediato) {
    // Recién ahora entra a Cocina
    emitToCocina('cocina:nuevo_pedido', pedidoCompleto);
    emitToCaja('pago:confirmado', pedidoCompleto);
    emitToPiso(mesaInfo.piso_numero, 'pedido:estado_actualizado', pedidoCompleto);
  } else if (pedidoCompleto.estado === 'POR_VALIDAR_PAGO') {
    emitToCaja('pedido:por_validar_pago', pedidoCompleto);
  } else if (pedidoCompleto.estado === 'PENDIENTE_PAGO') {
    emitToCaja('pedido:pendiente_pago', pedidoCompleto);
    emitToPiso(mesaInfo.piso_numero, 'pedido:pendiente_cobro_mesa', {
      pedido: pedidoCompleto,
      alerta: alertaCobro,
    });
  }

  emitMesaActualizada(mesaInfo.piso_numero, {
    mesa_id: mesaInfo.mesa_id,
    mesa_codigo: mesaInfo.mesa_codigo,
    piso_numero: mesaInfo.piso_numero,
    estado: 'OCUPADA',
  });

  return pedidoCompleto;
}

/**
 * Confirma el pago de un pedido PENDIENTE_PAGO o POR_VALIDAR_PAGO (ejecutado por Caja, Mozo o Admin).
 * Emite el comprobante (Boleta/Factura) y RECIÉN envía el pedido a Cocina en tiempo real.
 */
export async function confirmarPagoPedido({
  pedidoId,
  usuarioId,
  montoRecibido = null,
  metodoPagoOverride = null,
  codigoOperacion = null,
}) {
  const resultado = await withTransaction(async (client) => {
    const pedRes = await client.query(
      `SELECT p.id, p.codigo, p.estado, p.total, p.sesion_mesa_id,
              pg.id AS pago_id, pg.estado AS pago_estado, pg.metodo_pago,
              pg.tipo_comprobante_solicitado, pg.codigo_operacion,
              m.id AS mesa_id, m.codigo AS mesa_codigo, pi.numero AS piso_numero
       FROM pedidos p
       JOIN pagos pg ON pg.pedido_id = p.id
       JOIN sesiones_mesa sm ON sm.id = p.sesion_mesa_id
       JOIN mesas m ON m.id = sm.mesa_id
       JOIN pisos pi ON pi.id = m.piso_id
       WHERE p.id = $1
       FOR UPDATE OF p, pg`,
      [pedidoId]
    );

    if (pedRes.rows.length === 0) {
      throw new AppError(404, 'Pedido no encontrado.');
    }

    const row = pedRes.rows[0];
    if (!['PENDIENTE_PAGO', 'POR_VALIDAR_PAGO'].includes(row.estado)) {
      throw new AppError(400, `El pedido ${row.codigo} ya se encuentra en estado ${row.estado}.`);
    }

    const metodoFinal = metodoPagoOverride ? metodoPagoOverride.toUpperCase() : row.metodo_pago;
    const recibidoNum =
      montoRecibido !== null && montoRecibido !== undefined ? Number(montoRecibido) : row.total;
    if (recibidoNum < row.total) {
      throw new AppError(400, 'El monto recibido es menor al total del pedido.');
    }
    const vuelto = Number((recibidoNum - row.total).toFixed(2));

    const turnoRes = await client.query(
      `SELECT id FROM turnos_caja WHERE estado = 'ABIERTO' ORDER BY abierto_en DESC LIMIT 1`
    );
    const turnoCajaId = turnoRes.rows[0]?.id || null;

    await client.query(
      `UPDATE pagos
       SET estado = 'CONFIRMADO',
           metodo_pago = $1,
           turno_caja_id = $2,
           confirmado_por_usuario_id = $3,
           monto_recibido = $4,
           vuelto = $5,
           codigo_operacion = COALESCE($6, codigo_operacion),
           pagado_en = NOW()
       WHERE id = $7`,
      [
        metodoFinal,
        turnoCajaId,
        usuarioId,
        recibidoNum,
        vuelto,
        codigoOperacion?.trim() || null,
        row.pago_id,
      ]
    );

    await client.query(
      `UPDATE pedidos SET estado = 'PAGADO', pagado_en = NOW() WHERE id = $1`,
      [pedidoId]
    );

    // Emitir Boleta o Factura con IGV 18%
    await emitirComprobanteTx(client, {
      pagoId: row.pago_id,
      tipoComprobante: row.tipo_comprobante_solicitado,
      total: row.total,
    });

    // Cerrar alertas de cobro asociadas a esa sesión
    await client.query(
      `UPDATE alertas_mesa
       SET estado = 'ATENDIDA', atendida_por_usuario_id = $1, atendida_en = NOW()
       WHERE sesion_mesa_id = $2 AND tipo = 'COBRO_EN_MESA' AND estado = 'PENDIENTE'`,
      [usuarioId, row.sesion_mesa_id]
    );

    const pedidoCompleto = await obtenerPedidoCompleto(pedidoId, client);
    return { pedidoCompleto, row };
  });

  const { pedidoCompleto, row } = resultado;

  // 1) Avisar al cliente en tiempo real que su pago fue validado + comprobante listo
  emitToMesa(row.mesa_id, 'pago:confirmado', pedidoCompleto);
  emitToMesa(row.mesa_id, 'pedido:estado_actualizado', pedidoCompleto);
  emitToSesion(row.sesion_mesa_id, 'pedido:estado_actualizado', pedidoCompleto);

  // 2) RECIÉN AHORA enviar a Cocina en tiempo real
  emitToCocina('cocina:nuevo_pedido', pedidoCompleto);

  // 3) Actualizar Caja y Mozo del piso
  emitToCaja('pago:confirmado', pedidoCompleto);
  emitToPiso(row.piso_numero, 'pedido:estado_actualizado', pedidoCompleto);
  emitMesaActualizada(row.piso_numero, {
    mesa_id: row.mesa_id,
    mesa_codigo: row.mesa_codigo,
    piso_numero: row.piso_numero,
    estado: 'OCUPADA',
  });

  return pedidoCompleto;
}
