import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      ok: false,
      error: err.message,
      details: err.details,
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      ok: false,
      error: 'Datos inválidos en la solicitud',
      details: err.errors.map((e) => ({
        campo: e.path.join('.'),
        mensaje: e.message,
      })),
    });
  }

  // Errores comunes de PostgreSQL
  if (err?.code === '23505') {
    return res.status(409).json({
      ok: false,
      error: 'Ya existe un registro con esos datos únicos.',
      details: err.detail || null,
    });
  }
  if (err?.code === '23503') {
    return res.status(400).json({
      ok: false,
      error: 'No se puede completar la operación porque existen registros relacionados.',
      details: err.detail || null,
    });
  }
  if (err?.code === '23514') {
    return res.status(400).json({
      ok: false,
      error: 'Los valores enviados incumplen una regla de validación de la base de datos.',
      details: err.detail || null,
    });
  }

  console.error('[API Error]', err);
  return res.status(500).json({
    ok: false,
    error: 'Error interno del servidor',
  });
}
