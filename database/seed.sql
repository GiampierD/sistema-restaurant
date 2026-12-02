-- =============================================================================
-- DATOS INICIALES (SEED) — RESTAURANTE "EL BUEN SABOR"
-- Comida Criolla & Parrillas | 3 Pisos | 18 Mesas | Moneda: Soles (PEN - S/)
-- Contraseña inicial de todos los usuarios demo: 123456
-- =============================================================================

-- 1. ROLES
INSERT INTO roles (nombre, descripcion) VALUES
('ADMIN',  'Administrador general del restaurante, carta, mesas QR, personal y reportes'),
('MOZO',   'Atención en pisos asignados, entrega de platos, cobro en mesa y liberación de mesas'),
('COCINA', 'Preparación de platos criollos, parrillas y bebidas (KDS) y control de stock'),
('CAJA',   'Apertura/cierre de caja, validación de Yape/Plin, cobros y emisión de Boletas/Facturas');

-- 2. PISOS (3 PISOS)
INSERT INTO pisos (numero, nombre, descripcion) VALUES
(1, 'Salón Principal',          'Primer piso: ambiente criollo tradicional, recepción y caja principal'),
(2, 'Salón Familiar & Parrillas','Segundo piso: mesas amplias para familias y grupos'),
(3, 'Terraza VIP',              'Tercer piso: ambiente panorámico al aire libre y reuniones especiales');

-- 3. USUARIOS DEMO (Contraseña para todos: 123456 — hash bcrypt)
INSERT INTO usuarios (nombre_completo, email, password_hash, rol_id, activo) VALUES
('Carlos Mendoza',  'admin@elbuensabor.pe',  '$2b$10$G4gzU9yVQYbJxZ0Q6MSm6OwXSLWuCUy5XUGEBBurNiRbpJoOqcdnu', (SELECT id FROM roles WHERE nombre = 'ADMIN'),  TRUE),
('Lucía Paredes',   'caja@elbuensabor.pe',   '$2b$10$G4gzU9yVQYbJxZ0Q6MSm6OwXSLWuCUy5XUGEBBurNiRbpJoOqcdnu', (SELECT id FROM roles WHERE nombre = 'CAJA'),   TRUE),
('Chef Diego Quispe','cocina@elbuensabor.pe','$2b$10$G4gzU9yVQYbJxZ0Q6MSm6OwXSLWuCUy5XUGEBBurNiRbpJoOqcdnu', (SELECT id FROM roles WHERE nombre = 'COCINA'), TRUE),
('Mateo Rojas',     'mozo1@elbuensabor.pe',  '$2b$10$G4gzU9yVQYbJxZ0Q6MSm6OwXSLWuCUy5XUGEBBurNiRbpJoOqcdnu', (SELECT id FROM roles WHERE nombre = 'MOZO'),   TRUE),
('Sofía Vargas',    'mozo2@elbuensabor.pe',  '$2b$10$G4gzU9yVQYbJxZ0Q6MSm6OwXSLWuCUy5XUGEBBurNiRbpJoOqcdnu', (SELECT id FROM roles WHERE nombre = 'MOZO'),   TRUE),
('Andrés Salazar',  'mozo3@elbuensabor.pe',  '$2b$10$G4gzU9yVQYbJxZ0Q6MSm6OwXSLWuCUy5XUGEBBurNiRbpJoOqcdnu', (SELECT id FROM roles WHERE nombre = 'MOZO'),   TRUE);

-- Asignación de Mozos a cada Piso
INSERT INTO usuario_pisos (usuario_id, piso_id) VALUES
((SELECT id FROM usuarios WHERE email = 'mozo1@elbuensabor.pe'), (SELECT id FROM pisos WHERE numero = 1)),
((SELECT id FROM usuarios WHERE email = 'mozo2@elbuensabor.pe'), (SELECT id FROM pisos WHERE numero = 2)),
((SELECT id FROM usuarios WHERE email = 'mozo3@elbuensabor.pe'), (SELECT id FROM pisos WHERE numero = 3));

-- 4. MESAS (6 MESAS POR PISO = 18 MESAS CON QR ÚNICO)
INSERT INTO mesas (piso_id, numero, codigo, capacidad, estado, qr_token) VALUES
-- Piso 1
((SELECT id FROM pisos WHERE numero = 1), 1, 'P1-M01', 2, 'DISPONIBLE', 'ebs-p1-m01-qr'),
((SELECT id FROM pisos WHERE numero = 1), 2, 'P1-M02', 4, 'DISPONIBLE', 'ebs-p1-m02-qr'),
((SELECT id FROM pisos WHERE numero = 1), 3, 'P1-M03', 4, 'DISPONIBLE', 'ebs-p1-m03-qr'),
((SELECT id FROM pisos WHERE numero = 1), 4, 'P1-M04', 4, 'DISPONIBLE', 'ebs-p1-m04-qr'),
((SELECT id FROM pisos WHERE numero = 1), 5, 'P1-M05', 6, 'DISPONIBLE', 'ebs-p1-m05-qr'),
((SELECT id FROM pisos WHERE numero = 1), 6, 'P1-M06', 2, 'DISPONIBLE', 'ebs-p1-m06-qr'),
-- Piso 2
((SELECT id FROM pisos WHERE numero = 2), 1, 'P2-M01', 4, 'DISPONIBLE', 'ebs-p2-m01-qr'),
((SELECT id FROM pisos WHERE numero = 2), 2, 'P2-M02', 4, 'DISPONIBLE', 'ebs-p2-m02-qr'),
((SELECT id FROM pisos WHERE numero = 2), 3, 'P2-M03', 6, 'DISPONIBLE', 'ebs-p2-m03-qr'),
((SELECT id FROM pisos WHERE numero = 2), 4, 'P2-M04', 6, 'DISPONIBLE', 'ebs-p2-m04-qr'),
((SELECT id FROM pisos WHERE numero = 2), 5, 'P2-M05', 8, 'DISPONIBLE', 'ebs-p2-m05-qr'),
((SELECT id FROM pisos WHERE numero = 2), 6, 'P2-M06', 4, 'DISPONIBLE', 'ebs-p2-m06-qr'),
-- Piso 3
((SELECT id FROM pisos WHERE numero = 3), 1, 'P3-M01', 2, 'DISPONIBLE', 'ebs-p3-m01-qr'),
((SELECT id FROM pisos WHERE numero = 3), 2, 'P3-M02', 4, 'DISPONIBLE', 'ebs-p3-m02-qr'),
((SELECT id FROM pisos WHERE numero = 3), 3, 'P3-M03', 4, 'DISPONIBLE', 'ebs-p3-m03-qr'),
((SELECT id FROM pisos WHERE numero = 3), 4, 'P3-M04', 6, 'DISPONIBLE', 'ebs-p3-m04-qr'),
((SELECT id FROM pisos WHERE numero = 3), 5, 'P3-M05', 8, 'DISPONIBLE', 'ebs-p3-m05-qr'),
((SELECT id FROM pisos WHERE numero = 3), 6, 'P3-M06', 4, 'DISPONIBLE', 'ebs-p3-m06-qr');

-- 5. SERIES DE COMPROBANTES PERÚ Y CLIENTE GENÉRICO
INSERT INTO series_comprobantes (tipo, serie, ultimo_correlativo, activo) VALUES
('BOLETA',  'B001', 0, TRUE),
('FACTURA', 'F001', 0, TRUE);

INSERT INTO clientes_fiscales (tipo_doc, num_doc, nombre_razon_social, direccion) VALUES
('SIN_DOC', '00000000', 'CLIENTES VARIOS', NULL);

-- 6. CATEGORÍAS DE LA CARTA (Bebidas integradas en Cocina)
INSERT INTO categorias (nombre, descripcion, orden, tipo_area) VALUES
('Entradas Criollas',       'Clásicos peruanos ideales para abrir el apetito',             1, 'COCINA'),
('Platos Criollos',         'Recetas tradicionales peruanas hechas al momento',            2, 'COCINA'),
('Parrillas al Carbón',     'Cortes selectos sellados a la brasa con término a elección',  3, 'PARRILLA'),
('Parrillas para Compartir','Tablas generosas al carbón para parejas, amigos y familias',  4, 'PARRILLA'),
('Bebidas de la Casa',      'Refrescos artesanales peruanos y bebidas heladas',            5, 'BEBIDA'),
('Postres Tradicionales',   'El cierre dulce de nuestra cocina limeña',                    6, 'POSTRE');

-- 7. INGREDIENTES Y ALÉRGENOS
INSERT INTO ingredientes (nombre, es_alergeno) VALUES
('Lácteos / Queso fresco', TRUE),
('Leche evaporada',        TRUE),
('Gluten / Harina de trigo', TRUE),
('Huevo',                  TRUE),
('Soya / Sillao',          TRUE),
('Maní / Nueces',          TRUE),
('Lomo fino de res',       FALSE),
('Bife ancho',             FALSE),
('Asado de tira / Churrasco', FALSE),
('Pechuga de pollo',       FALSE),
('Corazón de res',         FALSE),
('Costillas de cerdo',     FALSE),
('Chorizo artesanal',      FALSE),
('Papa amarilla',          FALSE),
('Papa blanca / frita',    FALSE),
('Arroz blanco',           FALSE),
('Ají amarillo',           FALSE),
('Rocoto',                 FALSE),
('Cebolla roja',           FALSE),
('Tomate',                 FALSE),
('Culantro',               FALSE),
('Frejoles canario',       FALSE),
('Albahaca y espinaca',    FALSE),
('Chimichurri de la casa', FALSE),
('Maíz morado',            FALSE),
('Limón fresco',           FALSE),
('Maracuyá',               FALSE),
('Chancaca y anís',        FALSE);

-- 8. ETIQUETAS (Filtros de carta y recomendaciones del Chatbot)
INSERT INTO etiquetas (nombre, tipo) VALUES
('criollo',        'ESTILO'),
('parrilla',       'ESTILO'),
('tradicional',    'ESTILO'),
('especialidad',   'PERFIL'),
('picante',        'PERFIL'),
('ligero',         'PERFIL'),
('refrescante',    'PERFIL'),
('dulce',          'PERFIL'),
('economico',      'PERFIL'),
('rapido',         'PERFIL'),
('vegetariano',    'DIETA'),
('sin_gluten',     'DIETA'),
('para_compartir', 'OCASION');

-- 9. PLATOS, PARRILLAS, BEBIDAS Y POSTRES (Precios en Soles S/ con IGV 18% incluido)
INSERT INTO platos
  (categoria_id, nombre, descripcion, precio, tiempo_prep_min, porciones, permite_termino, imagen_url, disponible, destacado)
VALUES
-- Entradas Criollas
((SELECT id FROM categorias WHERE nombre = 'Entradas Criollas'),
 'Papa a la Huancaína',
 'Rodajas de papa amarilla cubiertas con cremosa salsa de ají amarillo y queso fresco, aceituna botija y huevo duro.',
 18.00, 8, 1, FALSE,
 '/images/platos/papa-huancaina.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Entradas Criollas'),
 'Causa Rellena de Pollo',
 'Suave masa de papa amarilla sazonada con limón y ají amarillo, rellena de pollo deshilachado, palta y mayonesa casera.',
 22.00, 10, 1, FALSE,
 '/images/platos/causa-rellena.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Entradas Criollas'),
 'Anticuchos de Corazón a la Brasa',
 'Dos palitos de corazón de res macerados en ají panca y especias, dorados al carbón con papa dorada, choclo y ají carretillero.',
 28.00, 15, 1, FALSE,
 '/images/platos/anticuchos.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Entradas Criollas'),
 'Tequeños de Lomo Saltado (6 und.)',
 'Crujientes tequeños rellenos de lomo saltado jugoso y queso derretido, acompañados de guacamole fresco.',
 24.00, 10, 2, FALSE,
 '/images/platos/tequenos-lomo.jpg',
 TRUE, FALSE),

-- Platos Criollos
((SELECT id FROM categorias WHERE nombre = 'Platos Criollos'),
 'Lomo Saltado Clásico',
 'Trozos de lomo fino flambeados al wok con cebolla roja, tomate, sillao y vinagre, servido con papas amarillas fritas y arroz blanco graneado.',
 42.00, 16, 1, TRUE,
 '/images/platos/lomo-saltado.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Platos Criollos'),
 'Ají de Gallina de la Abuela',
 'Pechuga deshilachada en cremosa salsa de ají amarillo, leche evaporada, queso parmesano y pecanas, con arroz y papa amarilla.',
 34.00, 14, 1, FALSE,
 '/images/platos/aji-de-gallina.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Platos Criollos'),
 'Arroz con Pollo a la Norteña',
 'Arroz verde aromático al culantro y cerveza negra con presa dorada de pollo, zarza criolla y papa a la huancaína.',
 32.00, 15, 1, FALSE,
 '/images/platos/arroz-con-pollo.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Platos Criollos'),
 'Seco de Res con Frejoles',
 'Tierno asado de res cocinado lentamente en salsa de culantro y chicha de jora, acompañado de cremosos frejoles canario, arroz y zarza criolla.',
 38.00, 15, 1, FALSE,
 '/images/platos/seco-de-res.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Platos Criollos'),
 'Tacu Tacu con Lomo al Jugo',
 'Crocante tacu tacu de frejoles canario bañado con un generoso saltado de lomo fino al jugo y plátano frito.',
 46.00, 18, 1, TRUE,
 '/images/platos/tacu-tacu.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Platos Criollos'),
 'Tallarines Verdes con Bife Apanado',
 'Pasta al dente en pesto peruano de albahaca, espinaca y queso fresco, coronada con crocante bife apanado y papa a la huancaína.',
 39.00, 16, 1, FALSE,
 '/images/platos/tallarines-verdes.jpg',
 TRUE, FALSE),

-- Parrillas al Carbón
((SELECT id FROM categorias WHERE nombre = 'Parrillas al Carbón'),
 'Bife Ancho a la Parrilla (350g)',
 'Jugoso corte de bife ancho madurado, sellado al carbón con sal parrillera y chimichurri artesanal. Incluye guarnición a elección.',
 62.00, 22, 1, TRUE,
 '/images/platos/bife-ancho.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Parrillas al Carbón'),
 'Churrasco Clásico al Carbón (300g)',
 'Clásico churrasco suave a las brasas con mantequilla de hierbas y chimichurri de la casa. Incluye papas fritas o ensalada fresca.',
 48.00, 20, 1, TRUE,
 '/images/platos/churrasco-carbon.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Parrillas al Carbón'),
 'Pechuga de Pollo a la Parrilla',
 'Filete de pechuga marinado en finas hierbas y limón, asado al carbón. Opción ligera servida con ensalada fresca o papas doradas.',
 34.00, 16, 1, TRUE,
 '/images/platos/pechuga-parrilla.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Parrillas al Carbón'),
 'Costillas BBQ al Carbón',
 'Costillas de cerdo horneadas lentamente y terminadas al carbón con glaseado BBQ ahumado, papas fritas y ensalada coleslaw.',
 54.00, 22, 1, TRUE,
 '/images/platos/costillas-bbq.jpg',
 TRUE, TRUE),

-- Parrillas para Compartir
((SELECT id FROM categorias WHERE nombre = 'Parrillas para Compartir'),
 'Parrilla El Buen Sabor (Para 2)',
 'Tabla caliente con bife de res, filete de pollo, 2 chorizos artesanales, 2 palitos de anticucho, papas fritas, choclo y chimichurri.',
 98.00, 25, 2, TRUE,
 '/images/platos/parrilla-para-2.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Parrillas para Compartir'),
 'Gran Parrillada Familiar (Para 4)',
 'Festín al carbón: 2 bifes anchos, costillas BBQ, 2 pechugas al grill, 4 chorizos artesanales, 4 anticuchos, porción familiar de papas y ensalada.',
 179.00, 30, 4, TRUE,
 '/images/platos/parrillada-familiar.jpg',
 TRUE, TRUE),

-- Bebidas de la Casa (integradas en cocina)
((SELECT id FROM categorias WHERE nombre = 'Bebidas de la Casa'),
 'Jarra de Chicha Morada Artesanal (1L)',
 'Preparada diariamente con maíz morado, piña, manzana, canela, clavo y toque exacto de limón fresco.',
 20.00, 5, 4, FALSE,
 '/images/platos/jarra-chicha-morada.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Bebidas de la Casa'),
 'Vaso de Chicha Morada',
 'Refrescante vaso helado de nuestra chicha morada tradicional.',
 8.00, 4, 1, FALSE,
 '/images/platos/vaso-chicha-morada.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Bebidas de la Casa'),
 'Limonada Frozen de Hierbabuena',
 'Limonada granizada al instante con hojas frescas de hierbabuena y limones norteños.',
 12.00, 5, 1, FALSE,
 '/images/platos/limonada-frozen.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Bebidas de la Casa'),
 'Jarra de Maracuyá Helada (1L)',
 'Jugo natural de maracuyá recién exprimido, ligeramente ácido y perfecto para acompañar parrillas.',
 20.00, 5, 4, FALSE,
 '/images/platos/jarra-maracuya.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Bebidas de la Casa'),
 'Inca Kola 500ml',
 'La bebida de sabor nacional bien helada, perfecta compañera de nuestra comida criolla.',
 7.00, 2, 1, FALSE,
 '/images/platos/inca-kola.jpg',
 TRUE, FALSE),

-- Postres Tradicionales
((SELECT id FROM categorias WHERE nombre = 'Postres Tradicionales'),
 'Suspiro a la Limeña',
 'Manjar blanco tradicional de yemas y leche evaporada coronado con merengue al oporto y canela.',
 16.00, 6, 1, FALSE,
 '/images/platos/suspiro-limena.jpg',
 TRUE, TRUE),

((SELECT id FROM categorias WHERE nombre = 'Postres Tradicionales'),
 'Clásico Combinado (Mazamorra + Arroz con Leche)',
 'Mitad mazamorra morada con frutas secas y mitad cremoso arroz con leche espolvoreado con canela.',
 14.00, 6, 1, FALSE,
 '/images/platos/clasico-combinado.jpg',
 TRUE, FALSE),

((SELECT id FROM categorias WHERE nombre = 'Postres Tradicionales'),
 'Picarones con Miel de Chancaca (4 und.)',
 'Crujientes aros calientes de zapallo y camote recién fritos, bañados en miel artesanal de chancaca y anís.',
 18.00, 10, 2, FALSE,
 '/images/platos/picarones.jpg',
 TRUE, TRUE);

-- 10. RELACIÓN NORMALIZADA: PLATO_INGREDIENTES
INSERT INTO plato_ingredientes (plato_id, ingrediente_id, nota)
SELECT p.id, i.id, v.nota
FROM (VALUES
  ('Papa a la Huancaína', 'Papa amarilla', 'base'),
  ('Papa a la Huancaína', 'Lácteos / Queso fresco', 'salsa'),
  ('Papa a la Huancaína', 'Leche evaporada', 'salsa'),
  ('Papa a la Huancaína', 'Ají amarillo', 'salsa'),
  ('Papa a la Huancaína', 'Huevo', 'guarnición'),

  ('Causa Rellena de Pollo', 'Papa amarilla', 'base'),
  ('Causa Rellena de Pollo', 'Pechuga de pollo', 'relleno'),
  ('Causa Rellena de Pollo', 'Ají amarillo', 'sazón'),
  ('Causa Rellena de Pollo', 'Limón fresco', 'sazón'),
  ('Causa Rellena de Pollo', 'Huevo', 'mayonesa'),

  ('Anticuchos de Corazón a la Brasa', 'Corazón de res', 'principal'),
  ('Anticuchos de Corazón a la Brasa', 'Papa blanca / frita', 'guarnición'),
  ('Anticuchos de Corazón a la Brasa', 'Rocoto', 'salsa aparte'),

  ('Tequeños de Lomo Saltado (6 und.)', 'Lomo fino de res', 'relleno'),
  ('Tequeños de Lomo Saltado (6 und.)', 'Gluten / Harina de trigo', 'masa wonton'),
  ('Tequeños de Lomo Saltado (6 und.)', 'Lácteos / Queso fresco', 'relleno'),
  ('Tequeños de Lomo Saltado (6 und.)', 'Soya / Sillao', 'sazón'),

  ('Lomo Saltado Clásico', 'Lomo fino de res', 'principal'),
  ('Lomo Saltado Clásico', 'Cebolla roja', 'salteado'),
  ('Lomo Saltado Clásico', 'Tomate', 'salteado'),
  ('Lomo Saltado Clásico', 'Soya / Sillao', 'salsa'),
  ('Lomo Saltado Clásico', 'Papa amarilla', 'frita'),
  ('Lomo Saltado Clásico', 'Arroz blanco', 'acompañamiento'),

  ('Ají de Gallina de la Abuela', 'Pechuga de pollo', 'principal'),
  ('Ají de Gallina de la Abuela', 'Ají amarillo', 'salsa'),
  ('Ají de Gallina de la Abuela', 'Leche evaporada', 'salsa'),
  ('Ají de Gallina de la Abuela', 'Gluten / Harina de trigo', 'pan remojado'),
  ('Ají de Gallina de la Abuela', 'Maní / Nueces', 'pecanas'),
  ('Ají de Gallina de la Abuela', 'Arroz blanco', 'acompañamiento'),

  ('Arroz con Pollo a la Norteña', 'Pechuga de pollo', 'principal'),
  ('Arroz con Pollo a la Norteña', 'Arroz blanco', 'base'),
  ('Arroz con Pollo a la Norteña', 'Culantro', 'aderezo'),
  ('Arroz con Pollo a la Norteña', 'Cebolla roja', 'zarza'),

  ('Seco de Res con Frejoles', 'Asado de tira / Churrasco', 'principal'),
  ('Seco de Res con Frejoles', 'Culantro', 'salsa'),
  ('Seco de Res con Frejoles', 'Frejoles canario', 'guarnición'),
  ('Seco de Res con Frejoles', 'Arroz blanco', 'guarnición'),

  ('Tacu Tacu con Lomo al Jugo', 'Lomo fino de res', 'principal'),
  ('Tacu Tacu con Lomo al Jugo', 'Frejoles canario', 'tacu tacu'),
  ('Tacu Tacu con Lomo al Jugo', 'Arroz blanco', 'tacu tacu'),
  ('Tacu Tacu con Lomo al Jugo', 'Soya / Sillao', 'jugo'),

  ('Tallarines Verdes con Bife Apanado', 'Gluten / Harina de trigo', 'pasta y apanado'),
  ('Tallarines Verdes con Bife Apanado', 'Albahaca y espinaca', 'salsa pesto'),
  ('Tallarines Verdes con Bife Apanado', 'Lácteos / Queso fresco', 'salsa'),
  ('Tallarines Verdes con Bife Apanado', 'Leche evaporada', 'salsa'),
  ('Tallarines Verdes con Bife Apanado', 'Bife ancho', 'proteína'),

  ('Bife Ancho a la Parrilla (350g)', 'Bife ancho', 'corte 350g'),
  ('Bife Ancho a la Parrilla (350g)', 'Chimichurri de la casa', 'salsa'),
  ('Bife Ancho a la Parrilla (350g)', 'Papa blanca / frita', 'guarnición'),

  ('Churrasco Clásico al Carbón (300g)', 'Asado de tira / Churrasco', 'corte 300g'),
  ('Churrasco Clásico al Carbón (300g)', 'Chimichurri de la casa', 'salsa'),
  ('Churrasco Clásico al Carbón (300g)', 'Papa blanca / frita', 'guarnición'),

  ('Pechuga de Pollo a la Parrilla', 'Pechuga de pollo', 'principal'),
  ('Pechuga de Pollo a la Parrilla', 'Limón fresco', 'marinada'),
  ('Pechuga de Pollo a la Parrilla', 'Chimichurri de la casa', 'salsa'),

  ('Costillas BBQ al Carbón', 'Costillas de cerdo', 'principal'),
  ('Costillas BBQ al Carbón', 'Papa blanca / frita', 'guarnición'),

  ('Parrilla El Buen Sabor (Para 2)', 'Bife ancho', 'parrilla'),
  ('Parrilla El Buen Sabor (Para 2)', 'Pechuga de pollo', 'parrilla'),
  ('Parrilla El Buen Sabor (Para 2)', 'Chorizo artesanal', 'parrilla'),
  ('Parrilla El Buen Sabor (Para 2)', 'Corazón de res', 'anticuchos'),
  ('Parrilla El Buen Sabor (Para 2)', 'Chimichurri de la casa', 'salsa'),

  ('Gran Parrillada Familiar (Para 4)', 'Bife ancho', 'parrilla'),
  ('Gran Parrillada Familiar (Para 4)', 'Costillas de cerdo', 'parrilla'),
  ('Gran Parrillada Familiar (Para 4)', 'Pechuga de pollo', 'parrilla'),
  ('Gran Parrillada Familiar (Para 4)', 'Chorizo artesanal', 'parrilla'),
  ('Gran Parrillada Familiar (Para 4)', 'Corazón de res', 'anticuchos'),

  ('Jarra de Chicha Morada Artesanal (1L)', 'Maíz morado', 'base'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'Limón fresco', 'toque final'),
  ('Vaso de Chicha Morada', 'Maíz morado', 'base'),
  ('Vaso de Chicha Morada', 'Limón fresco', 'toque final'),
  ('Limonada Frozen de Hierbabuena', 'Limón fresco', 'base'),
  ('Jarra de Maracuyá Helada (1L)', 'Maracuyá', 'base'),

  ('Suspiro a la Limeña', 'Leche evaporada', 'manjar'),
  ('Suspiro a la Limeña', 'Huevo', 'yemas y merengue'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'Maíz morado', 'mazamorra'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'Leche evaporada', 'arroz con leche'),
  ('Picarones con Miel de Chancaca (4 und.)', 'Gluten / Harina de trigo', 'masa'),
  ('Picarones con Miel de Chancaca (4 und.)', 'Chancaca y anís', 'miel')
) AS v(plato_nombre, ing_nombre, nota)
JOIN platos p ON p.nombre = v.plato_nombre
JOIN ingredientes i ON i.nombre = v.ing_nombre;

-- 11. RELACIÓN NORMALIZADA: PLATO_ETIQUETAS
INSERT INTO plato_etiquetas (plato_id, etiqueta_id)
SELECT p.id, e.id
FROM (VALUES
  ('Papa a la Huancaína', 'criollo'),
  ('Papa a la Huancaína', 'tradicional'),
  ('Papa a la Huancaína', 'vegetariano'),
  ('Papa a la Huancaína', 'sin_gluten'),
  ('Papa a la Huancaína', 'ligero'),
  ('Papa a la Huancaína', 'economico'),
  ('Papa a la Huancaína', 'rapido'),

  ('Causa Rellena de Pollo', 'criollo'),
  ('Causa Rellena de Pollo', 'tradicional'),
  ('Causa Rellena de Pollo', 'sin_gluten'),
  ('Causa Rellena de Pollo', 'ligero'),
  ('Causa Rellena de Pollo', 'rapido'),

  ('Anticuchos de Corazón a la Brasa', 'parrilla'),
  ('Anticuchos de Corazón a la Brasa', 'criollo'),
  ('Anticuchos de Corazón a la Brasa', 'tradicional'),
  ('Anticuchos de Corazón a la Brasa', 'especialidad'),
  ('Anticuchos de Corazón a la Brasa', 'picante'),
  ('Anticuchos de Corazón a la Brasa', 'sin_gluten'),

  ('Tequeños de Lomo Saltado (6 und.)', 'criollo'),
  ('Tequeños de Lomo Saltado (6 und.)', 'para_compartir'),
  ('Tequeños de Lomo Saltado (6 und.)', 'rapido'),

  ('Lomo Saltado Clásico', 'criollo'),
  ('Lomo Saltado Clásico', 'tradicional'),
  ('Lomo Saltado Clásico', 'especialidad'),

  ('Ají de Gallina de la Abuela', 'criollo'),
  ('Ají de Gallina de la Abuela', 'tradicional'),
  ('Ají de Gallina de la Abuela', 'economico'),

  ('Arroz con Pollo a la Norteña', 'criollo'),
  ('Arroz con Pollo a la Norteña', 'tradicional'),
  ('Arroz con Pollo a la Norteña', 'sin_gluten'),
  ('Arroz con Pollo a la Norteña', 'economico'),

  ('Seco de Res con Frejoles', 'criollo'),
  ('Seco de Res con Frejoles', 'tradicional'),
  ('Seco de Res con Frejoles', 'sin_gluten'),

  ('Tacu Tacu con Lomo al Jugo', 'criollo'),
  ('Tacu Tacu con Lomo al Jugo', 'especialidad'),
  ('Tacu Tacu con Lomo al Jugo', 'sin_gluten'),

  ('Tallarines Verdes con Bife Apanado', 'criollo'),
  ('Tallarines Verdes con Bife Apanado', 'tradicional'),

  ('Bife Ancho a la Parrilla (350g)', 'parrilla'),
  ('Bife Ancho a la Parrilla (350g)', 'especialidad'),
  ('Bife Ancho a la Parrilla (350g)', 'sin_gluten'),

  ('Churrasco Clásico al Carbón (300g)', 'parrilla'),
  ('Churrasco Clásico al Carbón (300g)', 'sin_gluten'),

  ('Pechuga de Pollo a la Parrilla', 'parrilla'),
  ('Pechuga de Pollo a la Parrilla', 'ligero'),
  ('Pechuga de Pollo a la Parrilla', 'sin_gluten'),
  ('Pechuga de Pollo a la Parrilla', 'economico'),

  ('Costillas BBQ al Carbón', 'parrilla'),
  ('Costillas BBQ al Carbón', 'especialidad'),
  ('Costillas BBQ al Carbón', 'sin_gluten'),

  ('Parrilla El Buen Sabor (Para 2)', 'parrilla'),
  ('Parrilla El Buen Sabor (Para 2)', 'para_compartir'),
  ('Parrilla El Buen Sabor (Para 2)', 'especialidad'),
  ('Parrilla El Buen Sabor (Para 2)', 'sin_gluten'),

  ('Gran Parrillada Familiar (Para 4)', 'parrilla'),
  ('Gran Parrillada Familiar (Para 4)', 'para_compartir'),
  ('Gran Parrillada Familiar (Para 4)', 'especialidad'),
  ('Gran Parrillada Familiar (Para 4)', 'sin_gluten'),

  ('Jarra de Chicha Morada Artesanal (1L)', 'criollo'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'tradicional'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'refrescante'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'para_compartir'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'vegetariano'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'sin_gluten'),
  ('Jarra de Chicha Morada Artesanal (1L)', 'rapido'),

  ('Vaso de Chicha Morada', 'criollo'),
  ('Vaso de Chicha Morada', 'refrescante'),
  ('Vaso de Chicha Morada', 'economico'),
  ('Vaso de Chicha Morada', 'vegetariano'),
  ('Vaso de Chicha Morada', 'sin_gluten'),
  ('Vaso de Chicha Morada', 'rapido'),

  ('Limonada Frozen de Hierbabuena', 'refrescante'),
  ('Limonada Frozen de Hierbabuena', 'ligero'),
  ('Limonada Frozen de Hierbabuena', 'economico'),
  ('Limonada Frozen de Hierbabuena', 'vegetariano'),
  ('Limonada Frozen de Hierbabuena', 'sin_gluten'),
  ('Limonada Frozen de Hierbabuena', 'rapido'),

  ('Jarra de Maracuyá Helada (1L)', 'refrescante'),
  ('Jarra de Maracuyá Helada (1L)', 'para_compartir'),
  ('Jarra de Maracuyá Helada (1L)', 'vegetariano'),
  ('Jarra de Maracuyá Helada (1L)', 'sin_gluten'),
  ('Jarra de Maracuyá Helada (1L)', 'rapido'),

  ('Inca Kola 500ml', 'criollo'),
  ('Inca Kola 500ml', 'refrescante'),
  ('Inca Kola 500ml', 'economico'),
  ('Inca Kola 500ml', 'vegetariano'),
  ('Inca Kola 500ml', 'sin_gluten'),
  ('Inca Kola 500ml', 'rapido'),

  ('Suspiro a la Limeña', 'criollo'),
  ('Suspiro a la Limeña', 'tradicional'),
  ('Suspiro a la Limeña', 'dulce'),
  ('Suspiro a la Limeña', 'vegetariano'),
  ('Suspiro a la Limeña', 'sin_gluten'),
  ('Suspiro a la Limeña', 'rapido'),

  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'criollo'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'tradicional'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'dulce'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'vegetariano'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'sin_gluten'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'economico'),
  ('Clásico Combinado (Mazamorra + Arroz con Leche)', 'rapido'),

  ('Picarones con Miel de Chancaca (4 und.)', 'criollo'),
  ('Picarones con Miel de Chancaca (4 und.)', 'tradicional'),
  ('Picarones con Miel de Chancaca (4 und.)', 'dulce'),
  ('Picarones con Miel de Chancaca (4 und.)', 'vegetariano'),
  ('Picarones con Miel de Chancaca (4 und.)', 'para_compartir')
) AS v(plato_nombre, et_nombre)
JOIN platos p ON p.nombre = v.plato_nombre
JOIN etiquetas e ON e.nombre = v.et_nombre;
