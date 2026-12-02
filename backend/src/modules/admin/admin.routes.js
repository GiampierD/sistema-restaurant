import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import { requireStaffAuth, requireRoles } from '../../middlewares/auth.js';

const router = Router();

const crearUsuarioSchema = z.object({
  nombre_completo: z.string().min(3).max(120),
  email: z.string().email(),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres.'),
  rol_id: z.number().int().positive(),
  pisos_ids: z.array(z.number().int().positive()).optional().default([]),
  activo: z.boolean().default(true),
});

const actualizarUsuarioSchema = z.object({
  nombre_completo: z.string().min(3).max(120).optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  rol_id: z.number().int().positive().optional(),
  pisos_ids: z.array(z.number().int().positive()).optional(),
  activo: z.boolean().optional(),
});

// GET /api/admin/dashboard - Reportes y analítica SQL de El Buen Sabor
router.get(
  '/dashboard',
  requireStaffAuth,
  requireRoles('ADMIN', 'CAJA'),
  asyncHandler(async (req, res) => {
    const periodo = String(req.query.periodo || 'hoy');
    let filtroFecha = `pg.pagado_en >= CURRENT_DATE`;
    if (periodo === '7d') filtroFecha = `pg.pagado_en >= NOW() - INTERVAL '7 days'`;
    else if (periodo === '30d') filtroFecha = `pg.pagado_en >= NOW() - INTERVAL '30 days'`;
    else if (periodo === 'todo') filtroFecha = `TRUE`;

    const [
      kpisRes,
      porPisoRes,
      porMetodoRes,
      topPlatosRes,
      porDiaRes,
      mesasRes,
      chatbotRes,
      reservasRes,
    ] = await Promise.all([
      query(
        `SELECT
           COUNT(pg.id)::int AS total_pedidos_pagados,
           COALESCE(SUM(pg.monto), 0) AS ventas_totales,
           COALESCE(ROUND(AVG(pg.monto), 2), 0) AS ticket_promedio,
           COALESCE(SUM(c.op_gravada), 0) AS total_op_gravada,
           COALESCE(SUM(c.igv), 0) AS total_igv,
           COUNT(c.id) FILTER (WHERE sc.tipo = 'BOLETA')::int AS total_boletas,
           COUNT(c.id) FILTER (WHERE sc.tipo = 'FACTURA')::int AS total_facturas
         FROM pagos pg
         LEFT JOIN comprobantes c ON c.pago_id = pg.id
         LEFT JOIN series_comprobantes sc ON sc.id = c.serie_id
         WHERE pg.estado = 'CONFIRMADO' AND ${filtroFecha}`
      ),
      query(
        `SELECT pi.numero AS piso_numero, pi.nombre AS piso_nombre,
                COUNT(pg.id)::int AS pedidos,
                COALESCE(SUM(pg.monto), 0) AS ventas
         FROM pisos pi
         LEFT JOIN mesas m ON m.piso_id = pi.id
         LEFT JOIN sesiones_mesa sm ON sm.mesa_id = m.id
         LEFT JOIN pedidos p ON p.sesion_mesa_id = sm.id
         LEFT JOIN pagos pg ON pg.pedido_id = p.id AND pg.estado = 'CONFIRMADO' AND ${filtroFecha}
         WHERE pi.activo = TRUE
         GROUP BY pi.id
         ORDER BY pi.numero ASC`
      ),
      query(
        `SELECT pg.metodo_pago, COUNT(*)::int AS cantidad, COALESCE(SUM(pg.monto), 0) AS total
         FROM pagos pg
         WHERE pg.estado = 'CONFIRMADO' AND ${filtroFecha}
         GROUP BY pg.metodo_pago
         ORDER BY total DESC`
      ),
      query(
        `SELECT pl.id, pl.nombre, cat.nombre AS categoria_nombre,
                SUM(dp.cantidad)::int AS unidades_vendidas,
                COALESCE(SUM(dp.subtotal), 0) AS ingresos
         FROM detalle_pedidos dp
         JOIN pedidos p ON p.id = dp.pedido_id
         JOIN pagos pg ON pg.pedido_id = p.id
         JOIN platos pl ON pl.id = dp.plato_id
         JOIN categorias cat ON cat.id = pl.categoria_id
         WHERE pg.estado = 'CONFIRMADO' AND ${filtroFecha}
         GROUP BY pl.id, cat.nombre
         ORDER BY unidades_vendidas DESC, ingresos DESC
         LIMIT 8`
      ),
      query(
        `SELECT TO_CHAR(DATE(pg.pagado_en), 'YYYY-MM-DD') AS fecha,
                COUNT(*)::int AS pedidos,
                COALESCE(SUM(pg.monto), 0) AS ventas
         FROM pagos pg
         WHERE pg.estado = 'CONFIRMADO' AND pg.pagado_en >= NOW() - INTERVAL '7 days'
         GROUP BY DATE(pg.pagado_en)
         ORDER BY DATE(pg.pagado_en) ASC`
      ),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE activo = TRUE)::int AS total,
           COUNT(*) FILTER (WHERE activo = TRUE AND estado = 'OCUPADA')::int AS ocupadas,
           COUNT(*) FILTER (WHERE activo = TRUE AND estado = 'DISPONIBLE')::int AS disponibles
         FROM mesas`
      ),
      query(
        `SELECT COUNT(*)::int AS consultas,
                COUNT(*) FILTER (WHERE modo = 'GEMINI')::int AS con_gemini,
                COUNT(*) FILTER (WHERE modo = 'LOCAL')::int AS con_local
         FROM interacciones_chatbot`
      ),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE fecha_reserva = CURRENT_DATE AND estado IN ('PENDIENTE','CONFIRMADA','CHECKIN'))::int AS hoy_activas,
           COUNT(*) FILTER (WHERE fecha_reserva >= CURRENT_DATE AND estado IN ('PENDIENTE','CONFIRMADA'))::int AS proximas_confirmadas,
           COALESCE(SUM(cantidad_personas) FILTER (WHERE fecha_reserva = CURRENT_DATE AND estado IN ('PENDIENTE','CONFIRMADA','CHECKIN')), 0)::int AS comensales_hoy
         FROM reservas`
      ),
    ]);

    res.json({
      ok: true,
      periodo,
      kpis: kpisRes.rows[0],
      mesas: mesasRes.rows[0],
      ventas_por_piso: porPisoRes.rows,
      ventas_por_metodo: porMetodoRes.rows,
      top_platos: topPlatosRes.rows,
      ventas_ultimos_7_dias: porDiaRes.rows,
      chatbot_stats: chatbotRes.rows[0],
      reservas_stats: reservasRes.rows[0],
    });
  })
);

// GET /api/admin/roles
router.get(
  '/roles',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (_req, res) => {
    const resRoles = await query(`SELECT id, nombre, descripcion FROM roles ORDER BY id ASC`);
    res.json({ ok: true, roles: resRoles.rows });
  })
);

// GET /api/admin/usuarios
router.get(
  '/usuarios',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT u.id, u.nombre_completo, u.email, u.rol_id, r.nombre AS rol, u.activo, u.created_at,
              COALESCE(
                (SELECT json_agg(json_build_object('id', p.id, 'numero', p.numero, 'nombre', p.nombre) ORDER BY p.numero)
                 FROM usuario_pisos up
                 JOIN pisos p ON p.id = up.piso_id
                 WHERE up.usuario_id = u.id),
                '[]'::json
              ) AS pisos
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       ORDER BY r.id ASC, u.nombre_completo ASC`
    );
    res.json({ ok: true, usuarios: result.rows });
  })
);

// POST /api/admin/usuarios
router.post(
  '/usuarios',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = crearUsuarioSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(data.password, 10);

    const usuario = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO usuarios (nombre_completo, email, password_hash, rol_id, activo)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, nombre_completo, email, rol_id, activo, created_at`,
        [data.nombre_completo.trim(), data.email.trim().toLowerCase(), passwordHash, data.rol_id, data.activo]
      );
      const nuevo = ins.rows[0];
      for (const pisoId of data.pisos_ids) {
        await client.query(
          `INSERT INTO usuario_pisos (usuario_id, piso_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [nuevo.id, pisoId]
        );
      }
      return nuevo;
    });

    res.status(201).json({ ok: true, usuario });
  })
);

// PUT /api/admin/usuarios/:id
router.put(
  '/usuarios/:id',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const userId = Number(req.params.id);
    const data = actualizarUsuarioSchema.parse(req.body);

    const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : null;

    const usuario = await withTransaction(async (client) => {
      const upd = await client.query(
        `UPDATE usuarios
         SET nombre_completo = COALESCE($1, nombre_completo),
             email = COALESCE($2, email),
             password_hash = COALESCE($3, password_hash),
             rol_id = COALESCE($4, rol_id),
             activo = COALESCE($5, activo)
         WHERE id = $6
         RETURNING id, nombre_completo, email, rol_id, activo`,
        [
          data.nombre_completo?.trim() ?? null,
          data.email?.trim().toLowerCase() ?? null,
          passwordHash,
          data.rol_id ?? null,
          data.activo ?? null,
          userId,
        ]
      );
      if (upd.rows.length === 0) throw new AppError(404, 'Usuario no encontrado.');

      if (data.pisos_ids !== undefined) {
        await client.query(`DELETE FROM usuario_pisos WHERE usuario_id = $1`, [userId]);
        for (const pisoId of data.pisos_ids) {
          await client.query(
            `INSERT INTO usuario_pisos (usuario_id, piso_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [userId, pisoId]
          );
        }
      }
      return upd.rows[0];
    });

    res.json({ ok: true, usuario });
  })
);

export default router;
