-- =============================================================================
-- MIGRACIÓN 02: ACTUALIZAR IMÁGENES DE LOS 24 PLATOS A FOTOS LOCALES VERIFICADAS
-- Ejecutar en pgAdmin 4 (Query Tool) o con: npm --prefix backend run db:images
-- Conserva todos los pedidos, reservas, ventas y usuarios existentes.
-- =============================================================================

BEGIN;

-- Entradas Criollas
UPDATE platos SET imagen_url = '/images/platos/papa-huancaina.jpg'       WHERE nombre = 'Papa a la Huancaína';
UPDATE platos SET imagen_url = '/images/platos/causa-rellena.jpg'        WHERE nombre = 'Causa Rellena de Pollo';
UPDATE platos SET imagen_url = '/images/platos/anticuchos.jpg'           WHERE nombre = 'Anticuchos de Corazón a la Brasa';
UPDATE platos SET imagen_url = '/images/platos/tequenos-lomo.jpg'        WHERE nombre = 'Tequeños de Lomo Saltado (6 und.)';

-- Platos Criollos
UPDATE platos SET imagen_url = '/images/platos/lomo-saltado.jpg'         WHERE nombre = 'Lomo Saltado Clásico';
UPDATE platos SET imagen_url = '/images/platos/aji-de-gallina.jpg'       WHERE nombre = 'Ají de Gallina de la Abuela';
UPDATE platos SET imagen_url = '/images/platos/arroz-con-pollo.jpg'      WHERE nombre = 'Arroz con Pollo a la Norteña';
UPDATE platos SET imagen_url = '/images/platos/seco-de-res.jpg'          WHERE nombre = 'Seco de Res con Frejoles';
UPDATE platos SET imagen_url = '/images/platos/tacu-tacu.jpg'            WHERE nombre = 'Tacu Tacu con Lomo al Jugo';
UPDATE platos SET imagen_url = '/images/platos/tallarines-verdes.jpg'    WHERE nombre = 'Tallarines Verdes con Bife Apanado';

-- Parrillas al Carbón
UPDATE platos SET imagen_url = '/images/platos/bife-ancho.jpg'           WHERE nombre = 'Bife Ancho a la Parrilla (350g)';
UPDATE platos SET imagen_url = '/images/platos/churrasco-carbon.jpg'     WHERE nombre = 'Churrasco Clásico al Carbón (300g)';
UPDATE platos SET imagen_url = '/images/platos/pechuga-parrilla.jpg'     WHERE nombre = 'Pechuga de Pollo a la Parrilla';
UPDATE platos SET imagen_url = '/images/platos/costillas-bbq.jpg'        WHERE nombre = 'Costillas BBQ al Carbón';

-- Parrillas para Compartir
UPDATE platos SET imagen_url = '/images/platos/parrilla-para-2.jpg'      WHERE nombre = 'Parrilla El Buen Sabor (Para 2)';
UPDATE platos SET imagen_url = '/images/platos/parrillada-familiar.jpg'  WHERE nombre = 'Gran Parrillada Familiar (Para 4)';

-- Bebidas de la Casa
UPDATE platos SET imagen_url = '/images/platos/jarra-chicha-morada.jpg'  WHERE nombre = 'Jarra de Chicha Morada Artesanal (1L)';
UPDATE platos SET imagen_url = '/images/platos/vaso-chicha-morada.jpg'   WHERE nombre = 'Vaso de Chicha Morada';
UPDATE platos SET imagen_url = '/images/platos/limonada-frozen.jpg'      WHERE nombre = 'Limonada Frozen de Hierbabuena';
UPDATE platos SET imagen_url = '/images/platos/jarra-maracuya.jpg'       WHERE nombre = 'Jarra de Maracuyá Helada (1L)';
UPDATE platos SET imagen_url = '/images/platos/inca-kola.jpg'            WHERE nombre = 'Inca Kola 500ml';

-- Postres Tradicionales
UPDATE platos SET imagen_url = '/images/platos/suspiro-limena.jpg'       WHERE nombre = 'Suspiro a la Limeña';
UPDATE platos SET imagen_url = '/images/platos/clasico-combinado.jpg'    WHERE nombre = 'Clásico Combinado (Mazamorra + Arroz con Leche)';
UPDATE platos SET imagen_url = '/images/platos/picarones.jpg'            WHERE nombre = 'Picarones con Miel de Chancaca (4 und.)';

COMMIT;
