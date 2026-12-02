import { env } from '../config/env.js';

async function main() {
  const { apiKey, model } = env.gemini;

  if (!apiKey) {
    console.error('❌ GEMINI_API_KEY está vacía en backend/.env');
    process.exit(1);
  }

  console.log(`🔎 Probando conexión con Gemini API...`);
  console.log(`   Modelo configurado: ${model}`);
  console.log(`   Clave detectada:    ${apiKey.slice(0, 6)}... (${apiKey.length} caracteres)`);

  // 1. Probar endpoint generativelanguage.googleapis.com con header x-goog-api-key (estándar oficial)
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: 'Responde solo con JSON: {"estado":"ok","saludo":"Hola desde El Buen Sabor"}' }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (resp.ok) {
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    console.log(`\n✅ ¡CONEXIÓN EXITOSA CON GEMINI (${model})!`);
    console.log(`   Respuesta recibida: ${text.trim()}`);
    return;
  }

  const errText = await resp.text().catch(() => '');
  console.error(`\n❌ Gemini devolvió HTTP ${resp.status}:`);
  console.error(`   ${errText.slice(0, 500)}`);

  // 2. Si falló (por ejemplo 404 modelo no encontrado), listar modelos disponibles para esta clave
  console.log('\n📋 Consultando lista de modelos disponibles para tu clave...');
  const listResp = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
    headers: { 'x-goog-api-key': apiKey },
  });
  if (listResp.ok) {
    const listData = await listResp.json();
    const flashModels = (listData.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((name) => /gemini/i.test(name));
    console.log('   Modelos Gemini disponibles:', flashModels.slice(0, 15).join(', '));
  } else {
    const listErr = await listResp.text().catch(() => '');
    console.log(`   No se pudo listar modelos en generativelanguage (HTTP ${listResp.status}): ${listErr.slice(0, 200)}`);
  }

  process.exit(1);
}

main().catch((err) => {
  console.error('❌ Error al conectar con Gemini:', err.message || err);
  process.exit(1);
});
