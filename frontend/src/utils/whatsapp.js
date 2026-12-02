import { formatSoles, formatFechaHora, METODO_PAGO_LABEL, TERMINO_LABEL } from './format.js';

/**
 * Normaliza un número telefónico peruano o internacional para enlaces https://wa.me/
 * Ej.: "987 654 321" -> "51987654321", "+51 987-654-321" -> "51987654321"
 */
export function normalizarTelefonoWhatsApp(telefono = '') {
  const digits = String(telefono || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 9 && digits.startsWith('9')) {
    return `51${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('519')) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return '';
}

export function buildWhatsAppUrl(mensaje, telefono = '') {
  const numero = normalizarTelefonoWhatsApp(telefono);
  const texto = encodeURIComponent(mensaje);
  return numero ? `https://wa.me/${numero}?text=${texto}` : `https://wa.me/?text=${texto}`;
}

/**
 * Genera el resumen estructurado de una reserva para enviar o guardar por WhatsApp.
 */
export function buildMensajeReservaWhatsApp(reserva, restaurante = null) {
  const restNombre = restaurante?.name || 'El Buen Sabor';
  const restDir = restaurante?.address || 'Av. Gastronomía Peruana 450, Lima - Perú';
  const restTel = restaurante?.phone || '(01) 456-7890';

  const lineas = [
    `🍽️ *RESERVA CONFIRMADA — ${restNombre.toUpperCase()}*`,
    '',
    `🔖 *Código:* ${reserva.codigo}`,
    `👤 *Titular:* ${reserva.nombre_cliente}`,
    `📅 *Fecha:* ${reserva.fecha_reserva}`,
    `⏰ *Hora:* ${reserva.hora_reserva} hrs`,
    `👥 *Comensales:* ${reserva.cantidad_personas} persona(s)`,
    `🏛️ *Ubicación:* Piso ${reserva.piso_numero}${reserva.mesa_codigo ? ` · Mesa ${reserva.mesa_codigo}` : ''}`,
  ];

  if (reserva.notas) {
    lineas.push(`📝 *Nota:* ${reserva.notas}`);
  }

  lineas.push(
    '',
    `📍 *Dirección:* ${restDir}`,
    `📞 *Teléfono:* ${restTel}`,
    '⏳ _Tolerancia de llegada: 15 minutos._'
  );

  return lineas.join('\n');
}

/**
 * Genera una Boleta o Factura Electrónica legible y completa para enviar por WhatsApp.
 */
export function buildMensajeComprobanteWhatsApp(comp, restaurante = null) {
  const rest = comp?.restaurante || restaurante || {
    name: 'EL BUEN SABOR S.A.C.',
    ruc: '20601234567',
    address: 'Av. Gastronomía Peruana 450, Lima - Perú',
    phone: '(01) 456-7890',
  };

  const tipoTitulo =
    comp.tipo_comprobante === 'FACTURA'
      ? 'FACTURA ELECTRÓNICA'
      : 'BOLETA DE VENTA ELECTRÓNICA';

  const docCliente =
    comp.cliente_tipo_doc === 'SIN_DOC'
      ? 'Sin Doc.'
      : `${comp.cliente_tipo_doc}: ${comp.cliente_num_doc}`;

  const metodoPago = METODO_PAGO_LABEL[comp.metodo_pago] || comp.metodo_pago;

  const itemsText = (comp.items || []).map((item) => {
    const extras = [
      item.termino_coccion ? TERMINO_LABEL[item.termino_coccion] || item.termino_coccion : null,
      item.guarnicion,
    ]
      .filter(Boolean)
      .join(' · ');
    const base = `• ${item.cantidad}x ${item.plato_nombre} — ${formatSoles(item.subtotal)}`;
    return extras ? `${base}\n   _(${extras})_` : base;
  });

  const lineas = [
    `🧾 *${tipoTitulo}*`,
    `*${rest.name}*`,
    `RUC: ${rest.ruc}`,
    `📍 ${rest.address}`,
    '━━━━━━━━━━━━━━━━━━',
    `📄 *Comprobante:* ${comp.numero_completo}`,
    `📅 *Fecha:* ${formatFechaHora(comp.emitido_en)}`,
    `🍽️ *Mesa:* Piso ${comp.piso_numero} · ${comp.mesa_codigo} (Pedido ${comp.pedido_codigo})`,
    `👤 *Cliente:* ${String(comp.cliente_nombre || 'CLIENTES VARIOS').toUpperCase()} (${docCliente})`,
  ];

  if (comp.cliente_direccion) {
    lineas.push(`🏠 *Dirección:* ${comp.cliente_direccion}`);
  }

  lineas.push(
    '━━━━━━━━━━━━━━━━━━',
    '*Detalle del consumo:*',
    ...itemsText,
    '━━━━━━━━━━━━━━━━━━',
    `Op. Gravada: ${formatSoles(comp.op_gravada)}`,
    `IGV (18%): ${formatSoles(comp.igv)}`,
    `💰 *TOTAL PAGADO: ${formatSoles(comp.total)}*`,
    `💳 *Método de pago:* ${metodoPago}${comp.codigo_operacion ? ` (Op: ${comp.codigo_operacion})` : ''}`
  );

  if (comp.monto_recibido > 0 && comp.metodo_pago === 'EFECTIVO') {
    lineas.push(`💵 Recibido: ${formatSoles(comp.monto_recibido)} · Vuelto: ${formatSoles(comp.vuelto)}`);
  }

  lineas.push(
    '━━━━━━━━━━━━━━━━━━',
    '✅ _Pago verificado · Precios incluyen IGV (18%)_',
    '¡Gracias por elegir *El Buen Sabor*!'
  );

  return lineas.join('\n');
}
