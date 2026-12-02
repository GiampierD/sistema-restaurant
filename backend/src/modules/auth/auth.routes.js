import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import { requireStaffAuth, signStaffToken } from '../../middlewares/auth.js';
import { loginLimiter } from '../../middlewares/rateLimiter.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email('Ingresa un correo electrónico válido.'),
  password: z.string().min(4, 'La contraseña debe tener al menos 4 caracteres.'),
});

const cambiarPasswordSchema = z.object({
  passwordActual: z.string().min(4),
  passwordNueva: z.string().min(6, 'La nueva contraseña debe tener al menos 6 caracteres.'),
});

// POST /api/auth/login
router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);

    const result = await query(
      `SELECT u.id, u.nombre_completo, u.email, u.password_hash, u.activo, r.nombre AS rol,
              COALESCE(
                (SELECT json_agg(json_build_object('id', p.id, 'numero', p.numero, 'nombre', p.nombre) ORDER BY p.numero)
                 FROM usuario_pisos up
                 JOIN pisos p ON p.id = up.piso_id
                 WHERE up.usuario_id = u.id),
                '[]'::json
              ) AS pisos
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE LOWER(u.email) = LOWER($1)`,
      [email.trim()]
    );

    if (result.rows.length === 0) {
      throw new AppError(401, 'Credenciales incorrectas.');
    }

    const user = result.rows[0];
    if (!user.activo) {
      throw new AppError(403, 'Tu cuenta está desactivada. Contacta al administrador.');
    }

    const passwordValida = await bcrypt.compare(password, user.password_hash);
    if (!passwordValida) {
      throw new AppError(401, 'Credenciales incorrectas.');
    }

    const safeUser = {
      id: user.id,
      nombre_completo: user.nombre_completo,
      email: user.email,
      rol: user.rol,
      pisos: user.pisos,
    };

    const token = signStaffToken(safeUser);
    res.json({
      ok: true,
      token,
      usuario: safeUser,
      restaurante: env.restaurant,
    });
  })
);

// GET /api/auth/me
router.get(
  '/me',
  requireStaffAuth,
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      usuario: req.user,
      restaurante: env.restaurant,
    });
  })
);

// POST /api/auth/cambiar-password
router.post(
  '/cambiar-password',
  requireStaffAuth,
  asyncHandler(async (req, res) => {
    const { passwordActual, passwordNueva } = cambiarPasswordSchema.parse(req.body);
    const result = await query(`SELECT password_hash FROM usuarios WHERE id = $1`, [req.user.id]);
    const valido = await bcrypt.compare(passwordActual, result.rows[0].password_hash);
    if (!valido) {
      throw new AppError(400, 'La contraseña actual no coincide.');
    }
    const nuevoHash = await bcrypt.hash(passwordNueva, 10);
    await query(`UPDATE usuarios SET password_hash = $1 WHERE id = $2`, [nuevoHash, req.user.id]);
    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
  })
);

export default router;
