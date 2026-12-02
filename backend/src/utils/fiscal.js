import { AppError } from '../middlewares/errorHandler.js';

/**
 * Desglosa un monto en Soles (PEN) que YA incluye IGV 18% según normativa peruana.
 */
export function calcularDesgloseIGV(totalConIgv) {
  const total = Number(Number(totalConIgv).toFixed(2));
  const opGravada = Number((total / 1.18).toFixed(2));
  const igv = Number((total - opGravada).toFixed(2));
  return { opGravada, igv, total };
}

/**
 * Valida y normaliza datos fiscales para Boleta o Factura en Perú.
 */
export function validarDatosFiscales({ tipoComprobante, clienteDoc, clienteNombre, clienteDireccion, total }) {
  const tipo = (tipoComprobante || 'BOLETA').toUpperCase();
  const docLimpio = (clienteDoc || '').trim();
  const nombreLimpio = (clienteNombre || '').trim();
  const direccionLimpia = (clienteDireccion || '').trim();

  if (tipo === 'FACTURA') {
    if (!/^(10|15|17|20)\d{9}$/.test(docLimpio)) {
      throw new AppError(
        400,
        'Para emitir FACTURA debes ingresar un RUC válido de 11 dígitos (inicia con 10, 15, 17 o 20).'
      );
    }
    if (nombreLimpio.length < 3) {
      throw new AppError(400, 'Para emitir FACTURA debes ingresar la Razón Social.');
    }
    if (direccionLimpia.length < 5) {
      throw new AppError(400, 'Para emitir FACTURA debes ingresar la Dirección Fiscal.');
    }
    return {
      tipoComprobante: 'FACTURA',
      tipoDoc: 'RUC',
      numDoc: docLimpio,
      nombreRazonSocial: nombreLimpio,
      direccion: direccionLimpia,
    };
  }

  // BOLETA
  if (total >= 700) {
    if (!/^\d{8}$/.test(docLimpio)) {
      throw new AppError(400, 'Para BOLETAS desde S/ 700.00 es obligatorio ingresar un DNI válido de 8 dígitos.');
    }
    if (nombreLimpio.length < 3) {
      throw new AppError(400, 'Para BOLETAS desde S/ 700.00 es obligatorio ingresar el nombre completo.');
    }
    return {
      tipoComprobante: 'BOLETA',
      tipoDoc: 'DNI',
      numDoc: docLimpio,
      nombreRazonSocial: nombreLimpio,
      direccion: direccionLimpia || null,
    };
  }

  if (docLimpio) {
    if (!/^\d{8}$/.test(docLimpio)) {
      throw new AppError(400, 'Si ingresas DNI para la boleta, debe tener exactamente 8 dígitos numéricos.');
    }
    return {
      tipoComprobante: 'BOLETA',
      tipoDoc: 'DNI',
      numDoc: docLimpio,
      nombreRazonSocial: nombreLimpio || 'CLIENTE BOLETA',
      direccion: direccionLimpia || null,
    };
  }

  return {
    tipoComprobante: 'BOLETA',
    tipoDoc: 'SIN_DOC',
    numDoc: '00000000',
    nombreRazonSocial: nombreLimpio || 'CLIENTES VARIOS',
    direccion: null,
  };
}

/**
 * Inserta o actualiza el cliente fiscal en la tabla normalizada clientes_fiscales.
 */
export async function upsertClienteFiscal(client, datosFiscales) {
  // Para SIN_DOC reutilizamos el registro genérico si no hay nombre personalizado o actualizamos si corresponde
  const { tipoDoc, numDoc, nombreRazonSocial, direccion } = datosFiscales;
  const result = await client.query(
    `INSERT INTO clientes_fiscales (tipo_doc, num_doc, nombre_razon_social, direccion)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tipo_doc, num_doc)
     DO UPDATE SET
       nombre_razon_social = CASE
         WHEN EXCLUDED.tipo_doc = 'SIN_DOC' THEN clientes_fiscales.nombre_razon_social
         ELSE EXCLUDED.nombre_razon_social
       END,
       direccion = COALESCE(EXCLUDED.direccion, clientes_fiscales.direccion)
     RETURNING id`,
    [tipoDoc, numDoc, nombreRazonSocial, direccion]
  );
  return result.rows[0].id;
}

/**
 * Emite una Boleta (B001) o Factura (F001) dentro de una transacción con bloqueo FOR UPDATE
 * para asegurar numeración correlativa sin duplicados ni huecos.
 */
export async function emitirComprobanteTx(client, { pagoId, tipoComprobante, total }) {
  // Verificar si ya existe comprobante para este pago (idempotencia)
  const existing = await client.query(
    `SELECT * FROM v_comprobantes_completos WHERE pago_id = $1`,
    [pagoId]
  );
  if (existing.rows.length > 0) {
    return existing.rows[0];
  }

  const serieRes = await client.query(
    `SELECT id, tipo, serie, ultimo_correlativo
     FROM series_comprobantes
     WHERE tipo = $1 AND activo = TRUE
     FOR UPDATE`,
    [tipoComprobante]
  );

  if (serieRes.rows.length === 0) {
    throw new AppError(500, `No existe serie activa configurada para ${tipoComprobante}.`);
  }

  const serieRow = serieRes.rows[0];
  const nuevoCorrelativo = serieRow.ultimo_correlativo + 1;

  await client.query(
    `UPDATE series_comprobantes SET ultimo_correlativo = $1 WHERE id = $2`,
    [nuevoCorrelativo, serieRow.id]
  );

  const { opGravada, igv, total: totalExacto } = calcularDesgloseIGV(total);

  await client.query(
    `INSERT INTO comprobantes (pago_id, serie_id, correlativo, op_gravada, igv, total, moneda)
     VALUES ($1, $2, $3, $4, $5, $6, 'PEN')`,
    [pagoId, serieRow.id, nuevoCorrelativo, opGravada, igv, totalExacto]
  );

  const fullRes = await client.query(
    `SELECT * FROM v_comprobantes_completos WHERE pago_id = $1`,
    [pagoId]
  );
  return fullRes.rows[0];
}
