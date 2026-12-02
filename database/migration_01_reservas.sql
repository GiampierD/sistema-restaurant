-- =============================================================================
-- MIGRACIÓN 01: MÓDULO DE RESERVAS DE MESAS (3 PISOS)
-- Ejecutar en pgAdmin 4 solo si ya habías creado la BD antes de este cambio.
-- Si ejecutas schema.sql desde cero, esta tabla ya está incluida.
-- =============================================================================

CREATE TABLE IF NOT EXISTS reservas (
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

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'trg_reservas_updated_at'
    ) THEN
        CREATE TRIGGER trg_reservas_updated_at
        BEFORE UPDATE ON reservas
        FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reservas_fecha_piso ON reservas(fecha_reserva, piso_id);
CREATE INDEX IF NOT EXISTS idx_reservas_mesa_fecha ON reservas(mesa_id, fecha_reserva);
CREATE INDEX IF NOT EXISTS idx_reservas_estado ON reservas(estado);
