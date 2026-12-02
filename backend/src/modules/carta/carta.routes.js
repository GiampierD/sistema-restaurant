import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { asyncHandler, AppError } from '../../middlewares/errorHandler.js';
import { requireStaffAuth, requireRoles } from '../../middlewares/auth.js';
import { emitToCarta, emitToCocina } from '../../sockets/index.js';

const router = Router();

const categoriaSchema = z.object({
  nombre: z.string().min(2).max(80),
  descripcion: z.string().max(300).optional().nullable(),
  orden: z.number().int().min(0).default(0),
  tipo_area: z.enum(['COCINA', 'PARRILLA', 'BEBIDA', 'POSTRE']).default('COCINA'),
  activo: z.boolean().default(true),
});

const platoSchema = z.object({
  categoria_id: z.number().int().positive(),
  nombre: z.string().min(2).max(120),
  descripcion: z.string().min(5),
  precio: z.number().positive(),
  tiempo_prep_min: z.number().int().min(1).max(120).default(15),
  porciones: z.number().int().min(1).max(12).default(1),
  permite_termino: z.boolean().default(false),
  imagen_url: z.string().max(500).optional().nullable(),
  disponible: z.boolean().default(true),
  destacado: z.boolean().default(false),
  activo: z.boolean().default(true),
  ingredientes: z
    .array(
      z.object({
        ingrediente_id: z.number().int().positive(),
        nota: z.string().max(80).optional().nullable(),
      })
    )
    .optional(),
  etiquetas_ids: z.array(z.number().int().positive()).optional(),
});

// GET /api/carta - Carta completa con categorías, ingredientes, alérgenos y etiquetas
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { categoriaId, etiqueta, q, soloDisponibles, incluirInactivos } = req.query;

    const categoriasRes = await query(
      `SELECT id, nombre, descripcion, orden, tipo_area, activo
       FROM categorias
       ${incluirInactivos === 'true' ? '' : 'WHERE activo = TRUE'}
       ORDER BY orden ASC, nombre ASC`
    );

    const conditions = [];
    const params = [];

    if (incluirInactivos !== 'true') {
      conditions.push('pl.activo = TRUE');
      conditions.push('cat.activo = TRUE');
    }
    if (soloDisponibles === 'true') {
      conditions.push('pl.disponible = TRUE');
    }
    if (categoriaId) {
      params.push(Number(categoriaId));
      conditions.push(`pl.categoria_id = $${params.length}`);
    }
    if (q && String(q).trim()) {
      params.push(`%${String(q).trim()}%`);
      conditions.push(`(pl.nombre ILIKE $${params.length} OR pl.descripcion ILIKE $${params.length})`);
    }
    if (etiqueta && String(etiqueta).trim()) {
      params.push(String(etiqueta).trim().toLowerCase());
      conditions.push(
        `EXISTS (
          SELECT 1 FROM plato_etiquetas pe
          JOIN etiquetas e ON e.id = pe.etiqueta_id
          WHERE pe.plato_id = pl.id AND LOWER(e.nombre) = $${params.length}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const platosRes = await query(
      `SELECT pl.id, pl.categoria_id, cat.nombre AS categoria_nombre, cat.tipo_area,
              pl.nombre, pl.descripcion, pl.precio, pl.tiempo_prep_min, pl.porciones,
              pl.permite_termino, pl.imagen_url, pl.disponible, pl.destacado, pl.activo,
              COALESCE((
                SELECT json_agg(
                  json_build_object(
                    'id', ing.id,
                    'nombre', ing.nombre,
                    'es_alergeno', ing.es_alergeno,
                    'nota', pi.nota
                  ) ORDER BY ing.es_alergeno DESC, ing.nombre ASC
                )
                FROM plato_ingredientes pi
                JOIN ingredientes ing ON ing.id = pi.ingrediente_id
                WHERE pi.plato_id = pl.id
              ), '[]'::json) AS ingredientes,
              COALESCE((
                SELECT json_agg(
                  json_build_object('id', et.id, 'nombre', et.nombre, 'tipo', et.tipo)
                  ORDER BY et.nombre ASC
                )
                FROM plato_etiquetas pe
                JOIN etiquetas et ON et.id = pe.etiqueta_id
                WHERE pe.plato_id = pl.id
              ), '[]'::json) AS etiquetas
       FROM platos pl
       JOIN categorias cat ON cat.id = pl.categoria_id
       ${whereClause}
       ORDER BY cat.orden ASC, pl.destacado DESC, pl.nombre ASC`,
      params
    );

    const etiquetasRes = await query(`SELECT id, nombre, tipo FROM etiquetas ORDER BY tipo, nombre`);

    res.json({
      ok: true,
      categorias: categoriasRes.rows,
      platos: platosRes.rows,
      etiquetas: etiquetasRes.rows,
    });
  })
);

// GET /api/carta/metadata - Catálogos auxiliares para formularios Admin
router.get(
  '/metadata',
  requireStaffAuth,
  asyncHandler(async (_req, res) => {
    const [categorias, ingredientes, etiquetas] = await Promise.all([
      query(`SELECT * FROM categorias ORDER BY orden ASC, nombre ASC`),
      query(`SELECT * FROM ingredientes ORDER BY es_alergeno DESC, nombre ASC`),
      query(`SELECT * FROM etiquetas ORDER BY tipo ASC, nombre ASC`),
    ]);

    res.json({
      ok: true,
      categorias: categorias.rows,
      ingredientes: ingredientes.rows,
      etiquetas: etiquetas.rows,
    });
  })
);

// GET /api/carta/platos/:id - Detalle individual de plato + sugerencias de acompañamiento
router.get(
  '/platos/:id',
  asyncHandler(async (req, res) => {
    const platoId = Number(req.params.id);
    const platoRes = await query(
      `SELECT pl.id, pl.categoria_id, cat.nombre AS categoria_nombre, cat.tipo_area,
              pl.nombre, pl.descripcion, pl.precio, pl.tiempo_prep_min, pl.porciones,
              pl.permite_termino, pl.imagen_url, pl.disponible, pl.destacado, pl.activo,
              COALESCE((
                SELECT json_agg(
                  json_build_object(
                    'id', ing.id,
                    'nombre', ing.nombre,
                    'es_alergeno', ing.es_alergeno,
                    'nota', pi.nota
                  ) ORDER BY ing.es_alergeno DESC, ing.nombre ASC
                )
                FROM plato_ingredientes pi
                JOIN ingredientes ing ON ing.id = pi.ingrediente_id
                WHERE pi.plato_id = pl.id
              ), '[]'::json) AS ingredientes,
              COALESCE((
                SELECT json_agg(
                  json_build_object('id', et.id, 'nombre', et.nombre, 'tipo', et.tipo)
                  ORDER BY et.nombre ASC
                )
                FROM plato_etiquetas pe
                JOIN etiquetas et ON et.id = pe.etiqueta_id
                WHERE pe.plato_id = pl.id
              ), '[]'::json) AS etiquetas
       FROM platos pl
       JOIN categorias cat ON cat.id = pl.categoria_id
       WHERE pl.id = $1`,
      [platoId]
    );

    if (platoRes.rows.length === 0) {
      throw new AppError(404, 'Plato no encontrado.');
    }

    const plato = platoRes.rows[0];
    // Sugerir acompañamientos (bebidas si es plato fuerte, postres/entradas si es bebida)
    const areaSugerida = plato.tipo_area === 'BEBIDA' ? ['COCINA', 'PARRILLA'] : ['BEBIDA', 'POSTRE'];
    const sugeridosRes = await query(
      `SELECT pl.id, pl.nombre, pl.precio, pl.imagen_url, cat.nombre AS categoria_nombre, cat.tipo_area
       FROM platos pl
       JOIN categorias cat ON cat.id = pl.categoria_id
       WHERE pl.activo = TRUE AND pl.disponible = TRUE AND pl.id <> $1
         AND cat.tipo_area = ANY($2::text[])
       ORDER BY pl.destacado DESC, RANDOM()
       LIMIT 3`,
      [platoId, areaSugerida]
    );

    res.json({
      ok: true,
      plato,
      sugerencias: sugeridosRes.rows,
    });
  })
);

// PATCH /api/carta/platos/:id/disponibilidad - Cocina o Admin agota/habilita plato en tiempo real
router.patch(
  '/platos/:id/disponibilidad',
  requireStaffAuth,
  requireRoles('COCINA', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const platoId = Number(req.params.id);
    const { disponible } = z.object({ disponible: z.boolean() }).parse(req.body);

    const upd = await query(
      `UPDATE platos SET disponible = $1 WHERE id = $2 RETURNING id, nombre, disponible`,
      [disponible, platoId]
    );
    if (upd.rows.length === 0) throw new AppError(404, 'Plato no encontrado.');

    const payload = upd.rows[0];
    emitToCarta('plato:disponibilidad', payload);
    emitToCocina('plato:disponibilidad', payload);

    res.json({ ok: true, plato: payload });
  })
);

// POST /api/carta/categorias - Admin crea categoría
router.post(
  '/categorias',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = categoriaSchema.parse(req.body);
    const result = await query(
      `INSERT INTO categorias (nombre, descripcion, orden, tipo_area, activo)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [data.nombre.trim(), data.descripcion || null, data.orden, data.tipo_area, data.activo]
    );
    res.status(201).json({ ok: true, categoria: result.rows[0] });
  })
);

// PUT /api/carta/categorias/:id - Admin actualiza categoría
router.put(
  '/categorias/:id',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = categoriaSchema.partial().parse(req.body);
    const result = await query(
      `UPDATE categorias
       SET nombre = COALESCE($1, nombre),
           descripcion = COALESCE($2, descripcion),
           orden = COALESCE($3, orden),
           tipo_area = COALESCE($4, tipo_area),
           activo = COALESCE($5, activo)
       WHERE id = $6 RETURNING *`,
      [data.nombre ?? null, data.descripcion ?? null, data.orden ?? null, data.tipo_area ?? null, data.activo ?? null, id]
    );
    if (result.rows.length === 0) throw new AppError(404, 'Categoría no encontrada.');
    res.json({ ok: true, categoria: result.rows[0] });
  })
);

// POST /api/carta/ingredientes - Admin crea ingrediente/alérgeno
router.post(
  '/ingredientes',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { nombre, es_alergeno } = z
      .object({ nombre: z.string().min(2).max(80), es_alergeno: z.boolean().default(false) })
      .parse(req.body);
    const result = await query(
      `INSERT INTO ingredientes (nombre, es_alergeno) VALUES ($1, $2) RETURNING *`,
      [nombre.trim(), es_alergeno]
    );
    res.status(201).json({ ok: true, ingrediente: result.rows[0] });
  })
);

// POST /api/carta/etiquetas - Admin crea etiqueta
router.post(
  '/etiquetas',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { nombre, tipo } = z
      .object({
        nombre: z.string().min(2).max(50),
        tipo: z.enum(['ESTILO', 'DIETA', 'PERFIL', 'OCASION']).default('PERFIL'),
      })
      .parse(req.body);
    const result = await query(
      `INSERT INTO etiquetas (nombre, tipo) VALUES ($1, $2) RETURNING *`,
      [nombre.trim().toLowerCase(), tipo]
    );
    res.status(201).json({ ok: true, etiqueta: result.rows[0] });
  })
);

// POST /api/carta/platos - Admin crea plato con ingredientes y etiquetas
router.post(
  '/platos',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = platoSchema.parse(req.body);

    const plato = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO platos
         (categoria_id, nombre, descripcion, precio, tiempo_prep_min, porciones,
          permite_termino, imagen_url, disponible, destacado, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          data.categoria_id,
          data.nombre.trim(),
          data.descripcion.trim(),
          data.precio,
          data.tiempo_prep_min,
          data.porciones,
          data.permite_termino,
          data.imagen_url || null,
          data.disponible,
          data.destacado,
          data.activo,
        ]
      );
      const nuevo = ins.rows[0];

      if (data.ingredientes?.length) {
        for (const item of data.ingredientes) {
          await client.query(
            `INSERT INTO plato_ingredientes (plato_id, ingrediente_id, nota) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [nuevo.id, item.ingrediente_id, item.nota || null]
          );
        }
      }
      if (data.etiquetas_ids?.length) {
        for (const etId of data.etiquetas_ids) {
          await client.query(
            `INSERT INTO plato_etiquetas (plato_id, etiqueta_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [nuevo.id, etId]
          );
        }
      }
      return nuevo;
    });

    emitToCarta('carta:actualizada', { plato_id: plato.id });
    res.status(201).json({ ok: true, plato });
  })
);

// PUT /api/carta/platos/:id - Admin actualiza plato
router.put(
  '/platos/:id',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const platoId = Number(req.params.id);
    const data = platoSchema.partial().parse(req.body);

    const plato = await withTransaction(async (client) => {
      const upd = await client.query(
        `UPDATE platos
         SET categoria_id = COALESCE($1, categoria_id),
             nombre = COALESCE($2, nombre),
             descripcion = COALESCE($3, descripcion),
             precio = COALESCE($4, precio),
             tiempo_prep_min = COALESCE($5, tiempo_prep_min),
             porciones = COALESCE($6, porciones),
             permite_termino = COALESCE($7, permite_termino),
             imagen_url = COALESCE($8, imagen_url),
             disponible = COALESCE($9, disponible),
             destacado = COALESCE($10, destacado),
             activo = COALESCE($11, activo)
         WHERE id = $12
         RETURNING *`,
        [
          data.categoria_id ?? null,
          data.nombre?.trim() ?? null,
          data.descripcion?.trim() ?? null,
          data.precio ?? null,
          data.tiempo_prep_min ?? null,
          data.porciones ?? null,
          data.permite_termino ?? null,
          data.imagen_url ?? null,
          data.disponible ?? null,
          data.destacado ?? null,
          data.activo ?? null,
          platoId,
        ]
      );
      if (upd.rows.length === 0) throw new AppError(404, 'Plato no encontrado.');

      if (data.ingredientes !== undefined) {
        await client.query(`DELETE FROM plato_ingredientes WHERE plato_id = $1`, [platoId]);
        for (const item of data.ingredientes) {
          await client.query(
            `INSERT INTO plato_ingredientes (plato_id, ingrediente_id, nota) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [platoId, item.ingrediente_id, item.nota || null]
          );
        }
      }
      if (data.etiquetas_ids !== undefined) {
        await client.query(`DELETE FROM plato_etiquetas WHERE plato_id = $1`, [platoId]);
        for (const etId of data.etiquetas_ids) {
          await client.query(
            `INSERT INTO plato_etiquetas (plato_id, etiqueta_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [platoId, etId]
          );
        }
      }
      return upd.rows[0];
    });

    emitToCarta('plato:disponibilidad', {
      id: plato.id,
      nombre: plato.nombre,
      disponible: plato.disponible,
    });
    res.json({ ok: true, plato });
  })
);

// DELETE /api/carta/platos/:id - Soft delete para preservar historial contable
router.delete(
  '/platos/:id',
  requireStaffAuth,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const platoId = Number(req.params.id);
    const upd = await query(
      `UPDATE platos SET activo = FALSE, disponible = FALSE WHERE id = $1 RETURNING id, nombre`,
      [platoId]
    );
    if (upd.rows.length === 0) throw new AppError(404, 'Plato no encontrado.');
    emitToCarta('carta:actualizada', { plato_id: platoId });
    res.json({ ok: true, mensaje: `Plato "${upd.rows[0].nombre}" desactivado de la carta.` });
  })
);

export default router;
