import { z } from 'zod';

/**
 * Esquemas centralizados de validación con Zod para React Hook Form.
 * Replican y complementan las reglas de negocio peruanas y del backend Node.js.
 */

export function fechaHoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

// -----------------------------------------------------------------------------
// 1. LOGIN DEL PERSONAL
// -----------------------------------------------------------------------------
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Ingresa tu correo electrónico.')
    .email('Ingresa un correo electrónico válido.'),
  password: z
    .string()
    .min(4, 'La contraseña debe tener al menos 4 caracteres.'),
});

// -----------------------------------------------------------------------------
// 2. RESERVAS PÚBLICAS (PORTADA "/")
// -----------------------------------------------------------------------------
export const reservaSchema = z.object({
  piso_id: z.string().min(1, 'Selecciona el piso de tu preferencia.'),
  fecha_reserva: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha válida.')
    .refine((val) => val >= fechaHoyISO(), 'No puedes reservar en una fecha pasada.'),
  hora_reserva: z.string().regex(/^\d{2}:\d{2}$/, 'Selecciona una hora válida.'),
  cantidad_personas: z.coerce
    .number({ invalid_type_error: 'Indica la cantidad de personas.' })
    .int()
    .min(1, 'Mínimo 1 persona.')
    .max(20, 'Máximo 20 personas por reserva.'),
  nombre_cliente: z
    .string()
    .trim()
    .min(3, 'Ingresa tu nombre completo (mín. 3 caracteres).')
    .max(120, 'Máximo 120 caracteres.'),
  telefono: z
    .string()
    .trim()
    .refine((val) => val.replace(/\D/g, '').length >= 7, 'Ingresa un teléfono o WhatsApp válido (mín. 7 dígitos).')
    .refine((val) => val.length <= 25, 'Teléfono demasiado largo.'),
  email: z
    .string()
    .trim()
    .email('Correo electrónico inválido.')
    .or(z.literal(''))
    .optional(),
  notas: z.string().max(300, 'Máximo 300 caracteres.').optional(),
});

export const consultarReservaSchema = z.object({
  codigo: z
    .string()
    .trim()
    .min(5, 'Ingresa tu código de reserva (ej. RES-A1B2C3).')
    .max(20, 'Código demasiado largo.'),
});

export const cancelarReservaSchema = z.object({
  telefono: z
    .string()
    .trim()
    .refine((val) => val.replace(/\D/g, '').length >= 7, 'Ingresa el teléfono con el que reservaste.'),
});

// -----------------------------------------------------------------------------
// 3. CHECKOUT PREPAGO (BOLETA / FACTURA SUNAT + YAPE / PLIN / TARJETA / EFECTIVO)
// -----------------------------------------------------------------------------
function validarReglasFiscales(data, ctx, totalPedido) {
  const doc = (data.clienteDoc || '').trim();
  const nombre = (data.clienteNombre || '').trim();
  const direccion = (data.clienteDireccion || '').trim();

  if (data.tipoComprobante === 'FACTURA') {
    if (!/^(10|15|17|20)\d{9}$/.test(doc)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['clienteDoc'],
        message: 'Ingresa un RUC válido de 11 dígitos (inicia con 10, 15, 17 o 20).',
      });
    }
    if (nombre.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['clienteNombre'],
        message: 'La Razón Social es obligatoria para Factura.',
      });
    }
    if (direccion.length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['clienteDireccion'],
        message: 'La Dirección Fiscal es obligatoria para Factura.',
      });
    }
    return;
  }

  // BOLETA
  if (totalPedido >= 700) {
    if (!/^\d{8}$/.test(doc)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['clienteDoc'],
        message: 'Para Boletas desde S/ 700.00 el DNI (8 dígitos) es obligatorio.',
      });
    }
    if (nombre.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['clienteNombre'],
        message: 'Ingresa el nombre completo para Boletas desde S/ 700.00.',
      });
    }
  } else if (doc && !/^\d{8}$/.test(doc)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['clienteDoc'],
      message: 'Si ingresas DNI, debe tener exactamente 8 dígitos numéricos.',
    });
  }
}

export function crearCheckoutSchema(totalPedido) {
  return z
    .object({
      nombreClienteMesa: z.string().max(100, 'Máximo 100 caracteres.').optional(),
      notasGenerales: z.string().max(300, 'Máximo 300 caracteres.').optional(),
      tipoComprobante: z.enum(['BOLETA', 'FACTURA']),
      clienteDoc: z.string().max(15).optional().default(''),
      clienteNombre: z.string().max(150).optional().default(''),
      clienteDireccion: z.string().max(200).optional().default(''),
      metodoPago: z.enum(['TARJETA', 'YAPE', 'PLIN', 'EFECTIVO']),
      codigoOperacion: z.string().max(60).optional().default(''),
      ultimos4Tarjeta: z.string().max(4).optional().default('4532'),
    })
    .superRefine((data, ctx) => {
      validarReglasFiscales(data, ctx, totalPedido);

      if (data.metodoPago === 'YAPE' || data.metodoPago === 'PLIN') {
        if ((data.codigoOperacion || '').trim().length < 4) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['codigoOperacion'],
            message: `Ingresa el código de operación ${data.metodoPago} (mín. 4 caracteres).`,
          });
        }
      }

      if (data.metodoPago === 'TARJETA') {
        if (!/^\d{4}$/.test((data.ultimos4Tarjeta || '').trim())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['ultimos4Tarjeta'],
            message: 'Ingresa 4 dígitos numéricos de referencia.',
          });
        }
      }
    });
}

// -----------------------------------------------------------------------------
// 4. ADMINISTRACIÓN (PLATOS, MESAS, PERSONAL)
// -----------------------------------------------------------------------------
export const platoFormSchema = z.object({
  categoria_id: z.coerce.number().int().positive('Selecciona una categoría.'),
  nombre: z.string().trim().min(2, 'Mínimo 2 caracteres.').max(120, 'Máximo 120 caracteres.'),
  descripcion: z.string().trim().min(5, 'Describe brevemente el plato (mín. 5 caracteres).'),
  precio: z.coerce
    .number({ invalid_type_error: 'Ingresa un precio válido.' })
    .positive('El precio debe ser mayor a S/ 0.'),
  tiempo_prep_min: z.coerce
    .number({ invalid_type_error: 'Ingresa un tiempo válido.' })
    .int()
    .min(1, 'Mínimo 1 min.')
    .max(120, 'Máximo 120 min.'),
  porciones: z.coerce
    .number({ invalid_type_error: 'Ingresa porciones válidas.' })
    .int()
    .min(1, 'Mínimo 1 persona.')
    .max(12, 'Máximo 12 personas.'),
  permite_termino: z.boolean().default(false),
  imagen_url: z
    .string()
    .trim()
    .url('Ingresa una URL de imagen válida (https://...)')
    .or(z.literal(''))
    .optional(),
  disponible: z.boolean().default(true),
  destacado: z.boolean().default(false),
});

export const crearMesaSchema = z.object({
  piso_id: z.coerce.number().int().positive('Selecciona un piso.'),
  numero: z.coerce
    .number({ invalid_type_error: 'Número inválido.' })
    .int()
    .min(1, 'Mínimo 1.')
    .max(99, 'Máximo 99.'),
  capacidad: z.coerce
    .number({ invalid_type_error: 'Capacidad inválida.' })
    .int()
    .min(1, 'Mínimo 1 persona.')
    .max(20, 'Máximo 20 personas.'),
});

export function crearUsuarioSchema(esEdicion) {
  return z.object({
    nombre_completo: z
      .string()
      .trim()
      .min(3, 'Ingresa el nombre completo (mín. 3 caracteres).')
      .max(120),
    email: z.string().trim().email('Ingresa un correo electrónico válido.'),
    password: esEdicion
      ? z
          .string()
          .refine(
            (v) => v.length === 0 || v.length >= 6,
            'Si cambias la contraseña, debe tener al menos 6 caracteres.'
          )
      : z.string().min(6, 'La contraseña debe tener al menos 6 caracteres.'),
    rol_id: z.coerce.number().int().positive('Selecciona un rol.'),
    activo: z.boolean().default(true),
  });
}

// -----------------------------------------------------------------------------
// 5. CAJA Y MOZO (TURNOS, ARQUEO, COBRO EN MESA, PEDIDO ASISTIDO)
// -----------------------------------------------------------------------------
export const abrirTurnoCajaSchema = z.object({
  monto_inicial: z.coerce
    .number({ invalid_type_error: 'Ingresa un monto válido.' })
    .min(0, 'El fondo inicial no puede ser negativo.'),
});

export const cerrarTurnoCajaSchema = z.object({
  monto_final_real: z.coerce
    .number({ invalid_type_error: 'Ingresa el efectivo contado.' })
    .min(0, 'El monto no puede ser negativo.'),
});

export function crearCobroMesaSchema(totalPedido) {
  return z
    .object({
      metodoCobro: z.enum(['EFECTIVO', 'POS_MOZO']),
      montoRecibido: z.coerce.number({ invalid_type_error: 'Ingresa un monto válido.' }).optional(),
    })
    .superRefine((data, ctx) => {
      if (data.metodoCobro === 'EFECTIVO') {
        if (data.montoRecibido === undefined || Number.isNaN(data.montoRecibido)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['montoRecibido'],
            message: 'Ingresa el monto recibido en efectivo.',
          });
        } else if (data.montoRecibido < totalPedido) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['montoRecibido'],
            message: `Debe ser al menos S/ ${Number(totalPedido).toFixed(2)}.`,
          });
        }
      }
    });
}

export function crearPedidoAsistidoSchema(totalPedido) {
  return z
    .object({
      metodoPago: z.enum(['EFECTIVO', 'POS_MOZO', 'YAPE', 'PLIN']),
      cobrarAhora: z.boolean().default(true),
      tipoComprobante: z.enum(['BOLETA', 'FACTURA']),
      clienteDoc: z.string().max(15).optional().default(''),
      clienteNombre: z.string().max(150).optional().default(''),
      clienteDireccion: z.string().max(200).optional().default(''),
      notasGenerales: z.string().max(300).optional().default(''),
    })
    .superRefine((data, ctx) => {
      validarReglasFiscales(data, ctx, totalPedido);
    });
}
