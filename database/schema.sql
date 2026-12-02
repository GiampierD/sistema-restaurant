-- =============================================================================
-- RESTAURANTE "EL BUEN SABOR" - COMIDA CRIOLLA & PARRILLAS (3 PISOS)
-- Esquema Relacional Normalizado (1FN, 2FN, 3FN) para PostgreSQL
-- Moneda: Soles Peruanos (PEN - S/) | IGV 18% incluido en precios de carta
-- Modelo Operativo: Prepago (Paga primero -> Recién entra a Cocina)
-- =============================================================================

-- Limpieza opcional para reinicialización limpia
DROP VIEW IF EXISTS v_comprobantes_completos CASCADE;
DROP VIEW IF EXISTS v_pedidos_resumen CASCADE;
DROP VIEW IF EXISTS v_platos_catalogo CASCADE;

DROP TABLE IF EXISTS reservas CASCADE;
DROP TABLE IF EXISTS interacciones_chatbot CASCADE;
DROP TABLE IF EXISTS alertas_mesa CASCADE;
DROP TABLE IF EXISTS comprobantes CASCADE;
DROP TABLE IF EXISTS series_comprobantes CASCADE;
DROP TABLE IF EXISTS pagos CASCADE;
DROP TABLE IF EXISTS clientes_fiscales CASCADE;
DROP TABLE IF EXISTS turnos_caja CASCADE;
DROP TABLE IF EXISTS detalle_pedidos CASCADE;
DROP TABLE IF EXISTS pedidos CASCADE;
DROP TABLE IF EXISTS plato_etiquetas CASCADE;
DROP TABLE IF EXISTS etiquetas CASCADE;
DROP TABLE IF EXISTS plato_ingredientes CASCADE;
DROP TABLE IF EXISTS ingredientes CASCADE;
DROP TABLE IF EXISTS platos CASCADE;
DROP TABLE IF EXISTS categorias CASCADE;
DROP TABLE IF EXISTS sesiones_mesa CASCADE;
DROP TABLE IF EXISTS mesas CASCADE;
DROP TABLE IF EXISTS usuario_pisos CASCADE;
DROP TABLE IF EXISTS pisos CASCADE;
DROP TABLE IF EXISTS usuarios CASCADE;
DROP TABLE IF EXISTS roles CASCADE;

-- =============================================================================
-- FUNCIÓN AUXILIAR PARA ACTUALIZAR updated_at AUTOMÁTICAMENTE
-- =============================================================================
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. SEGURIDAD, ROLES Y PERSONAL
-- =============================================================================
CREATE TABLE roles (
    id          SERIAL PRIMARY KEY,
    nombre      VARCHAR(30) NOT NULL UNIQUE
                CHECK (nombre IN ('ADMIN', 'MOZO', 'COCINA', 'CAJA')),
    descripcion TEXT
);

CREATE TABLE usuarios (
    id              SERIAL PRIMARY KEY,
    nombre_completo VARCHAR(120) NOT NULL,
    email           VARCHAR(120) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    rol_id          INTEGER NOT NULL REFERENCES roles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    activo          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_usuarios_updated_at
BEFORE UPDATE ON usuarios
FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 2. INFRAESTRUCTURA DEL RESTAURANTE (3 PISOS, MESAS Y SESIONES QR)
-- =============================================================================
CREATE TABLE pisos (
    id          SERIAL PRIMARY KEY,
    numero      SMALLINT NOT NULL UNIQUE CHECK (numero > 0),
    nombre      VARCHAR(80) NOT NULL,
    descripcion TEXT,
    activo      BOOLEAN NOT NULL DEFAULT TRUE
);

-- Relación N:M: asignación de mozos a pisos específicos
CREATE TABLE usuario_pisos (
    usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    piso_id     INTEGER NOT NULL REFERENCES pisos(id) ON DELETE CASCADE,
    PRIMARY KEY (usuario_id, piso_id)
);

CREATE TABLE mesas (
    id          SERIAL PRIMARY KEY,
    piso_id     INTEGER NOT NULL REFERENCES pisos(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    numero      SMALLINT NOT NULL CHECK (numero > 0),
    codigo      VARCHAR(20) NOT NULL UNIQUE,
    capacidad   SMALLINT NOT NULL DEFAULT 4 CHECK (capacidad BETWEEN 1 AND 20),
    estado      VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
                CHECK (estado IN ('DISPONIBLE', 'OCUPADA', 'MANTENIMIENTO')),
    qr_token    VARCHAR(64) NOT NULL UNIQUE,
    activo      BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (piso_id, numero)
);

CREATE TABLE sesiones_mesa (
    id                      SERIAL PRIMARY KEY,
    mesa_id                 INTEGER NOT NULL REFERENCES mesas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    codigo_sesion           VARCHAR(64) NOT NULL UNIQUE,
    estado                  VARCHAR(20) NOT NULL DEFAULT 'ABIERTA'
                            CHECK (estado IN ('ABIERTA', 'CERRADA')),
    abierta_en              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cerrada_en              TIMESTAMPTZ,
    cerrada_por_usuario_id  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);

-- Garantiza a nivel de BD que una mesa solo tenga una sesión ABIERTA simultánea
CREATE UNIQUE INDEX ux_sesiones_mesa_abierta
    ON sesiones_mesa (mesa_id)
    WHERE estado = 'ABIERTA';

-- =============================================================================
-- 3. CARTA DIGITAL NORMALIZADA (COMIDA CRIOLLA, PARRILLAS Y BEBIDAS)
-- =============================================================================
CREATE TABLE categorias (
    id          SERIAL PRIMARY KEY,
    nombre      VARCHAR(80) NOT NULL UNIQUE,
    descripcion TEXT,
    orden       SMALLINT NOT NULL DEFAULT 0,
    tipo_area   VARCHAR(20) NOT NULL DEFAULT 'COCINA'
                CHECK (tipo_area IN ('COCINA', 'PARRILLA', 'BEBIDA', 'POSTRE')),
    activo      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE platos (
    id              SERIAL PRIMARY KEY,
    categoria_id    INTEGER NOT NULL REFERENCES categorias(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    nombre          VARCHAR(120) NOT NULL UNIQUE,
    descripcion     TEXT NOT NULL,
    precio          NUMERIC(10, 2) NOT NULL CHECK (precio > 0), -- Soles (PEN), incluye IGV 18%
    tiempo_prep_min SMALLINT NOT NULL DEFAULT 15 CHECK (tiempo_prep_min > 0),
    porciones       SMALLINT NOT NULL DEFAULT 1 CHECK (porciones > 0),
    permite_termino BOOLEAN NOT NULL DEFAULT FALSE, -- Término de carne y guarnición para parrillas
    imagen_url      TEXT,
    disponible      BOOLEAN NOT NULL DEFAULT TRUE,
    destacado       BOOLEAN NOT NULL DEFAULT FALSE,
    activo          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_platos_updated_at
BEFORE UPDATE ON platos
FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE ingredientes (
    id          SERIAL PRIMARY KEY,
    nombre      VARCHAR(80) NOT NULL UNIQUE,
    es_alergeno BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE plato_ingredientes (
    plato_id        INTEGER NOT NULL REFERENCES platos(id) ON DELETE CASCADE,
    ingrediente_id  INTEGER NOT NULL REFERENCES ingredientes(id) ON DELETE RESTRICT,
    nota            VARCHAR(80),
    PRIMARY KEY (plato_id, ingrediente_id)
);

CREATE TABLE etiquetas (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(50) NOT NULL UNIQUE,
    tipo    VARCHAR(20) NOT NULL DEFAULT 'PERFIL'
            CHECK (tipo IN ('ESTILO', 'DIETA', 'PERFIL', 'OCASION'))
);

CREATE TABLE plato_etiquetas (
    plato_id    INTEGER NOT NULL REFERENCES platos(id) ON DELETE CASCADE,
    etiqueta_id INTEGER NOT NULL REFERENCES etiquetas(id) ON DELETE CASCADE,
    PRIMARY KEY (plato_id, etiqueta_id)
);

-- =============================================================================
-- 4. PEDIDOS Y DETALLE (CON PRECIO HISTÓRICO Y SUBTOTAL GENERADO)
-- =============================================================================
CREATE TABLE pedidos (
    id                          SERIAL PRIMARY KEY,
    codigo                      VARCHAR(24) NOT NULL UNIQUE,
    sesion_mesa_id              INTEGER NOT NULL REFERENCES sesiones_mesa(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    creado_por_usuario_id       INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, -- NULL = cliente QR
    nombre_cliente_mesa         VARCHAR(100),
    estado                      VARCHAR(24) NOT NULL DEFAULT 'PENDIENTE_PAGO'
                                CHECK (estado IN (
                                    'PENDIENTE_PAGO',
                                    'POR_VALIDAR_PAGO',
                                    'PAGADO',
                                    'EN_PREPARACION',
                                    'LISTO',
                                    'ENTREGADO',
                                    'CANCELADO'
                                )),
    notas_generales             TEXT,
    total                       NUMERIC(10, 2) NOT NULL CHECK (total > 0),
    pagado_en                   TIMESTAMPTZ,
    en_preparacion_en           TIMESTAMPTZ,
    listo_en                    TIMESTAMPTZ,
    entregado_en                TIMESTAMPTZ,
    entregado_por_usuario_id    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_pedidos_updated_at
BEFORE UPDATE ON pedidos
FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE detalle_pedidos (
    id              SERIAL PRIMARY KEY,
    pedido_id       INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    plato_id        INTEGER NOT NULL REFERENCES platos(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    cantidad        SMALLINT NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10, 2) NOT NULL CHECK (precio_unitario > 0),
    subtotal        NUMERIC(10, 2) GENERATED ALWAYS AS (ROUND(cantidad * precio_unitario, 2)) STORED,
    termino_coccion VARCHAR(30)
                    CHECK (termino_coccion IS NULL OR termino_coccion IN ('INGLES', 'MEDIO', 'TRES_CUARTOS', 'BIEN_COCIDO')),
    guarnicion      VARCHAR(60),
    notas_plato     TEXT
);

-- =============================================================================
-- 5. CAJA, PAGOS Y FACTURACIÓN PERUANA (BOLETAS Y FACTURAS CON IGV 18%)
-- =============================================================================
CREATE TABLE turnos_caja (
    id                      SERIAL PRIMARY KEY,
    usuario_id              INTEGER NOT NULL REFERENCES usuarios(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    monto_inicial           NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (monto_inicial >= 0),
    monto_final_esperado    NUMERIC(10, 2),
    monto_final_real        NUMERIC(10, 2),
    observaciones           TEXT,
    estado                  VARCHAR(15) NOT NULL DEFAULT 'ABIERTO'
                            CHECK (estado IN ('ABIERTO', 'CERRADO')),
    abierto_en              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cerrado_en              TIMESTAMPTZ
);

-- Entidad normalizada de clientes fiscales (evita repetir datos en pagos y comprobantes)
CREATE TABLE clientes_fiscales (
    id                  SERIAL PRIMARY KEY,
    tipo_doc            VARCHAR(10) NOT NULL CHECK (tipo_doc IN ('DNI', 'RUC', 'SIN_DOC')),
    num_doc             VARCHAR(15) NOT NULL,
    nombre_razon_social VARCHAR(150) NOT NULL,
    direccion           VARCHAR(200),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tipo_doc, num_doc)
);

CREATE TABLE pagos (
    id                          SERIAL PRIMARY KEY,
    pedido_id                   INTEGER NOT NULL UNIQUE REFERENCES pedidos(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    turno_caja_id               INTEGER REFERENCES turnos_caja(id) ON DELETE SET NULL,
    confirmado_por_usuario_id   INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cliente_fiscal_id           INTEGER NOT NULL REFERENCES clientes_fiscales(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    tipo_comprobante_solicitado VARCHAR(10) NOT NULL DEFAULT 'BOLETA'
                                CHECK (tipo_comprobante_solicitado IN ('BOLETA', 'FACTURA')),
    metodo_pago                 VARCHAR(20) NOT NULL
                                CHECK (metodo_pago IN ('TARJETA', 'YAPE', 'PLIN', 'EFECTIVO', 'POS_MOZO')),
    estado                      VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
                                CHECK (estado IN ('PENDIENTE', 'POR_VALIDAR', 'CONFIRMADO', 'RECHAZADO')),
    monto                       NUMERIC(10, 2) NOT NULL CHECK (monto > 0),
    monto_recibido              NUMERIC(10, 2),
    vuelto                      NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (vuelto >= 0),
    codigo_operacion            VARCHAR(60),
    pagado_en                   TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE series_comprobantes (
    id                  SERIAL PRIMARY KEY,
    tipo                VARCHAR(10) NOT NULL UNIQUE CHECK (tipo IN ('BOLETA', 'FACTURA')),
    serie               VARCHAR(6) NOT NULL UNIQUE,
    ultimo_correlativo  INTEGER NOT NULL DEFAULT 0 CHECK (ultimo_correlativo >= 0),
    activo              BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE comprobantes (
    id          SERIAL PRIMARY KEY,
    pago_id     INTEGER NOT NULL UNIQUE REFERENCES pagos(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    serie_id    INTEGER NOT NULL REFERENCES series_comprobantes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    correlativo INTEGER NOT NULL CHECK (correlativo > 0),
    op_gravada  NUMERIC(10, 2) NOT NULL CHECK (op_gravada >= 0),
    igv         NUMERIC(10, 2) NOT NULL CHECK (igv >= 0),
    total       NUMERIC(10, 2) NOT NULL CHECK (total > 0),
    moneda      VARCHAR(3) NOT NULL DEFAULT 'PEN',
    emitido_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (serie_id, correlativo)
);

-- =============================================================================
-- 6. ALERTAS EN SALÓN Y REGISTRO DEL CHATBOT ASISTENTE
-- =============================================================================
CREATE TABLE alertas_mesa (
    id                      SERIAL PRIMARY KEY,
    sesion_mesa_id          INTEGER NOT NULL REFERENCES sesiones_mesa(id) ON DELETE CASCADE,
    tipo                    VARCHAR(25) NOT NULL
                            CHECK (tipo IN ('LLAMAR_MOZO', 'COBRO_EN_MESA', 'PEDIDO_LISTO')),
    mensaje                 VARCHAR(200),
    estado                  VARCHAR(15) NOT NULL DEFAULT 'PENDIENTE'
                            CHECK (estado IN ('PENDIENTE', 'ATENDIDA')),
    atendida_por_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atendida_en             TIMESTAMPTZ
);

CREATE TABLE interacciones_chatbot (
    id                  SERIAL PRIMARY KEY,
    sesion_mesa_id      INTEGER NOT NULL REFERENCES sesiones_mesa(id) ON DELETE CASCADE,
    mensaje_usuario     TEXT NOT NULL,
    respuesta_bot       TEXT NOT NULL,
    platos_recomendados JSONB NOT NULL DEFAULT '[]'::jsonb,
    modo                VARCHAR(10) NOT NULL CHECK (modo IN ('GEMINI', 'LOCAL')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 6B. RESERVAS DE MESAS (PORTAL PÚBLICO -> GESTIÓN POR PISO)
-- =============================================================================
CREATE TABLE reservas (
    id                      SERIAL PRIMARY KEY,
    codigo                  VARCHAR(20) NOT NULL UNIQUE,
    piso_id                 INTEGER NOT NULL REFERENCES pisos(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    mesa_id                 INTEGER REFERENCES mesas(id) ON UPDATE CASCADE ON DELETE SET NULL,
    nombre_cliente          VARCHAR(120) NOT NULL,
    telefono                VARCHAR(25) NOT NULL,
    email                   VARCHAR(120),
    cantidad_personas       SMALLINT NOT NULL CHECK (cantidad_personas BETWEEN 1 AND 20),
    fecha_reserva           DATE NOT NULL,
    hora_reserva            TIME NOT NULL,
    duracion_min            SMALLINT NOT NULL DEFAULT 120 CHECK (duracion_min BETWEEN 30 AND 360),
    estado                  VARCHAR(20) NOT NULL DEFAULT 'CONFIRMADA'
                            CHECK (estado IN ('PENDIENTE', 'CONFIRMADA', 'CHECKIN', 'COMPLETADA', 'CANCELADA', 'NO_SHOW')),
    notas                   TEXT,
    atendida_por_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_reservas_updated_at
BEFORE UPDATE ON reservas
FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 7. ÍNDICES DE RENDIMIENTO
-- =============================================================================
CREATE INDEX idx_mesas_piso ON mesas(piso_id);
CREATE INDEX idx_platos_categoria ON platos(categoria_id);
CREATE INDEX idx_platos_disponible ON platos(disponible) WHERE activo = TRUE;
CREATE INDEX idx_pedidos_estado ON pedidos(estado);
CREATE INDEX idx_pedidos_sesion ON pedidos(sesion_mesa_id);
CREATE INDEX idx_pedidos_created_at ON pedidos(created_at DESC);
CREATE INDEX idx_detalle_pedido ON detalle_pedidos(pedido_id);
CREATE INDEX idx_pagos_estado ON pagos(estado);
CREATE INDEX idx_pagos_turno ON pagos(turno_caja_id);
CREATE INDEX idx_alertas_estado ON alertas_mesa(estado);
CREATE INDEX idx_reservas_fecha_piso ON reservas(fecha_reserva, piso_id);
CREATE INDEX idx_reservas_mesa_fecha ON reservas(mesa_id, fecha_reserva);
CREATE INDEX idx_reservas_estado ON reservas(estado);

-- =============================================================================
-- 8. VISTAS SQL (CONSULTAS LIMPIAS SIN ROMPER 3FN)
-- =============================================================================
CREATE OR REPLACE VIEW v_comprobantes_completos AS
SELECT
    c.id AS comprobante_id,
    s.tipo AS tipo_comprobante,
    s.serie,
    c.correlativo,
    s.serie || '-' || LPAD(c.correlativo::TEXT, 7, '0') AS numero_completo,
    c.op_gravada,
    c.igv,
    c.total,
    c.moneda,
    c.emitido_en,
    pg.id AS pago_id,
    pg.metodo_pago,
    pg.codigo_operacion,
    pg.monto_recibido,
    pg.vuelto,
    pg.pedido_id,
    p.codigo AS pedido_codigo,
    cf.tipo_doc AS cliente_tipo_doc,
    cf.num_doc AS cliente_num_doc,
    cf.nombre_razon_social AS cliente_nombre,
    cf.direccion AS cliente_direccion,
    m.codigo AS mesa_codigo,
    pi.numero AS piso_numero,
    pi.nombre AS piso_nombre
FROM comprobantes c
JOIN series_comprobantes s ON s.id = c.serie_id
JOIN pagos pg ON pg.id = c.pago_id
JOIN clientes_fiscales cf ON cf.id = pg.cliente_fiscal_id
JOIN pedidos p ON p.id = pg.pedido_id
JOIN sesiones_mesa sm ON sm.id = p.sesion_mesa_id
JOIN mesas m ON m.id = sm.mesa_id
JOIN pisos pi ON pi.id = m.piso_id;

CREATE OR REPLACE VIEW v_pedidos_resumen AS
SELECT
    p.id,
    p.codigo,
    p.sesion_mesa_id,
    p.estado,
    p.nombre_cliente_mesa,
    p.notas_generales,
    p.total,
    p.created_at,
    p.pagado_en,
    p.en_preparacion_en,
    p.listo_en,
    p.entregado_en,
    m.id AS mesa_id,
    m.codigo AS mesa_codigo,
    m.numero AS mesa_numero,
    pi.id AS piso_id,
    pi.numero AS piso_numero,
    pi.nombre AS piso_nombre,
    pg.id AS pago_id,
    pg.metodo_pago,
    pg.estado AS pago_estado,
    pg.codigo_operacion,
    pg.tipo_comprobante_solicitado,
    cf.tipo_doc AS cliente_tipo_doc,
    cf.num_doc AS cliente_num_doc,
    cf.nombre_razon_social AS cliente_nombre,
    c.id AS comprobante_id,
    CASE WHEN c.id IS NOT NULL
         THEN sc.serie || '-' || LPAD(c.correlativo::TEXT, 7, '0')
         ELSE NULL
    END AS comprobante_numero
FROM pedidos p
JOIN sesiones_mesa sm ON sm.id = p.sesion_mesa_id
JOIN mesas m ON m.id = sm.mesa_id
JOIN pisos pi ON pi.id = m.piso_id
LEFT JOIN pagos pg ON pg.pedido_id = p.id
LEFT JOIN clientes_fiscales cf ON cf.id = pg.cliente_fiscal_id
LEFT JOIN comprobantes c ON c.pago_id = pg.id
LEFT JOIN series_comprobantes sc ON sc.id = c.serie_id;
