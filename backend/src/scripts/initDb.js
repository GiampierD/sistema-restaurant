import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcrypt';
import { pool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const seedPath = path.resolve(__dirname, '../../../database/seed.sql');

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  let seedSql = fs.readFileSync(seedPath, 'utf8');

  // Reemplazar placeholder si existiera por un hash bcrypt fresco de "123456"
  if (seedSql.includes('__BCRYPT_HASH_123456__')) {
    const hash = await bcrypt.hash('123456', 10);
    seedSql = seedSql.replaceAll('__BCRYPT_HASH_123456__', hash);
  }

  console.log('🚀 Ejecutando database/schema.sql...');
  await pool.query(schemaSql);
  console.log('✅ Esquema 3FN creado correctamente.');

  console.log('🌱 Ejecutando database/seed.sql...');
  await pool.query(seedSql);
  console.log('✅ Datos iniciales de "El Buen Sabor" cargados correctamente.');

  console.log('\n👤 Cuentas demo (contraseña para todas: 123456):');
  console.log('   - Admin:   admin@elbuensabor.pe');
  console.log('   - Caja:    caja@elbuensabor.pe');
  console.log('   - Cocina:  cocina@elbuensabor.pe');
  console.log('   - Mozo P1: mozo1@elbuensabor.pe');
  console.log('   - Mozo P2: mozo2@elbuensabor.pe');
  console.log('   - Mozo P3: mozo3@elbuensabor.pe');

  await pool.end();
}

main().catch((err) => {
  console.error('❌ Error al inicializar la base de datos:', err);
  process.exit(1);
});
