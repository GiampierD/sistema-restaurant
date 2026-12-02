import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const migrationPath = path.resolve(__dirname, '../../../database/migration_02_imagenes.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  console.log('🖼️  Actualizando URLs de imágenes de los 24 platos en PostgreSQL...');
  await pool.query(sql);
  const res = await pool.query(`SELECT COUNT(*)::int AS total FROM platos WHERE imagen_url LIKE '/images/platos/%'`);
  console.log(`✅ Imágenes locales actualizadas correctamente (${res.rows[0].total} platos).`);
  await pool.end();
}

main().catch((err) => {
  console.error('❌ Error al actualizar imágenes:', err.message || err.code || err);
  process.exit(1);
});
