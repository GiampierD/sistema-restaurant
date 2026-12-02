import { query } from '../../config/db.js';
import { env } from '../../config/env.js';

function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STOPWORDS = new Set([
  'para', 'quiero', 'quisiera', 'algo', 'unos', 'unas', 'como', 'ayudes', 'ayuda',
  'elegir', 'plato', 'platos', 'comida', 'comer', 'bueno', 'rico', 'rica', 'tienen',
  'tienes', 'dame', 'recomienda', 'recomiendas', 'recomiendame', 'sugiere', 'opciones',
  'opcion', 'favor', 'hola', 'buenas', 'tardes', 'noches', 'dias', 'gracias', 'pero',
  'esta', 'este', 'esto', 'aqui', 'mesa', 'pedir', 'ordenar', 'puede', 'puedo', 'solo',
  'tambien', 'demas', 'mucho', 'poco', 'todo', 'todos', 'nada', 'hacer', 'menu', 'carta',
]);

async function obtenerCatalogoDisponible() {
  const res = await query(
    `SELECT pl.id, pl.categoria_id, pl.nombre, pl.descripcion, pl.precio, pl.tiempo_prep_min,
            pl.porciones, pl.permite_termino, pl.imagen_url, pl.disponible, pl.destacado,
            cat.nombre AS categoria_nombre, cat.tipo_area,
            COALESCE((
              SELECT json_agg(json_build_object('id', ing.id, 'nombre', ing.nombre, 'es_alergeno', ing.es_alergeno))
              FROM plato_ingredientes pi
              JOIN ingredientes ing ON ing.id = pi.ingrediente_id
              WHERE pi.plato_id = pl.id
            ), '[]'::json) AS ingredientes,
            COALESCE((
              SELECT array_agg(LOWER(et.nombre))
              FROM plato_etiquetas pe
              JOIN etiquetas et ON et.id = pe.etiqueta_id
              WHERE pe.plato_id = pl.id
            ), ARRAY[]::text[]) AS etiquetas
     FROM platos pl
     JOIN categorias cat ON cat.id = pl.categoria_id
     WHERE pl.activo = TRUE AND pl.disponible = TRUE AND cat.activo = TRUE
     ORDER BY cat.orden ASC, pl.destacado DESC, pl.nombre ASC`
  );
  return res.rows;
}

/**
 * Clasifica cada plato en un slot gastronómico claro: ENTRADA | PRINCIPAL | BEBIDA | POSTRE
 */
function clasificarSlotPlato(plato) {
  const catNorm = normalizar(plato.categoria_nombre);
  if (plato.tipo_area === 'BEBIDA') return 'BEBIDA';
  if (plato.tipo_area === 'POSTRE') return 'POSTRE';
  if (catNorm.includes('entrada')) return 'ENTRADA';
  return 'PRINCIPAL';
}

function obtenerPerfilProteina(plato) {
  const texto = normalizar(
    `${plato.nombre} ${plato.descripcion} ${(plato.ingredientes || []).map((i) => i.nombre).join(' ')}`
  );
  return {
    esRes: /\b(lomo|bife|churrasco|res|asado de tira|corazon de res|anticucho|parrilla el buen sabor|gran parrillada)\b/.test(texto),
    esPollo: /\b(pollo|pechuga|gallina)\b/.test(texto),
    esCerdo: /\b(cerdo|chancho|costilla|chorizo)\b/.test(texto),
    esCarne: /\b(lomo|bife|churrasco|res|asado|corazon|anticucho|pollo|pechuga|gallina|cerdo|chancho|costilla|chorizo)\b/.test(texto),
  };
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemma-4-26b-a4b-it',
];

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Construye el historial alternando estrictamente user/model y comenzando siempre por user
 * (evita rechazos cuando el saludo inicial del bot llega primero en el historial).
 */
function construirContentsGemini(historial, mensajeUsuario) {
  const turnos = [];
  for (const h of (historial || []).slice(-6)) {
    const text = String(h?.text || '').trim().slice(0, 900);
    if (!text) continue;
    const role = h.role === 'assistant' ? 'model' : 'user';
    if (turnos.length === 0 && role === 'model') continue;
    const prev = turnos[turnos.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${text}`;
    } else {
      turnos.push({ role, parts: [{ text }] });
    }
  }

  const ultimo = turnos[turnos.length - 1];
  const msgClean = String(mensajeUsuario || '').trim();
  if (ultimo && ultimo.role === 'user') {
    ultimo.parts[0].text = `${ultimo.parts[0].text}\n${msgClean}`;
  } else {
    turnos.push({ role: 'user', parts: [{ text: msgClean }] });
  }
  return turnos;
}

/**
 * Extrae el texto final ignorando bloques internos de pensamiento (part.thought === true)
 * que devuelven los modelos Gemini 3 / Gemma 4.
 */
function extraerTextoRespuestaGemini(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return '';

  const visibles = parts
    .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
    .map((p) => p.text.trim());
  if (visibles.length > 0) return visibles.join('\n');

  return parts
    .filter((p) => typeof p?.text === 'string' && p.text.trim())
    .map((p) => p.text.trim())
    .join('\n');
}

function parsearJsonGemini(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error('La respuesta no contiene un objeto JSON válido');
  }
}

async function invocarModeloGemini({ modelName, systemPrompt, contents, timeoutMs }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelName
  )}:generateContent`;

  const esGemma = /^gemma-/i.test(modelName);
  const payloadContents = esGemma
    ? contents.map((turn, idx) =>
        idx === 0
          ? { role: turn.role, parts: [{ text: `${systemPrompt}\n\nConsulta del cliente:\n${turn.parts[0].text}` }] }
          : turn
      )
    : contents;

  const requestBody = esGemma
    ? {
        contents: payloadContents,
        generationConfig: { temperature: 0.4 },
      }
    : {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: payloadContents,
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.gemini.apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify(requestBody),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      return { ok: false, status: resp.status, error: errBody.slice(0, 220) };
    }

    const data = await resp.json();
    const rawText = extraerTextoRespuestaGemini(data);
    if (!rawText) {
      return { ok: false, status: 200, error: 'Respuesta vacía del modelo' };
    }

    const parsed = parsearJsonGemini(rawText);
    return { ok: true, parsed };
  } catch (err) {
    return {
      ok: false,
      status: err?.name === 'AbortError' ? 408 : 0,
      error: `${err?.name || 'Error'}: ${err?.message || 'Error de red'}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Capa 1: Consulta a Gemini API con catálogo en vivo de El Buen Sabor,
 * reintento rápido ante picos 503 y cascada automática de modelos alternativos.
 */
async function consultarGemini(mensajeUsuario, historial, catalogo) {
  if (!env.gemini.apiKey) return null;

  const catalogoCompacto = catalogo.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    categoria: p.categoria_nombre,
    slot: clasificarSlotPlato(p),
    area: p.tipo_area,
    precio_soles: Number(p.precio),
    porciones: p.porciones,
    tiempo_min: p.tiempo_prep_min,
    permite_termino: p.permite_termino,
    etiquetas: p.etiquetas,
    alergenos: (p.ingredientes || []).filter((i) => i.es_alergeno).map((i) => i.nombre),
    ingredientes: (p.ingredientes || []).map((i) => i.nombre),
    descripcion: p.descripcion,
  }));

  const systemPrompt = `Eres "SaborBot", el concierge gastronómico experto y amable del restaurante peruano "El Buen Sabor" (especialidad: comida criolla y parrillas al carbón, moneda: Soles peruanos S/).
Reglas ESTRICTAS:
1. SOLO puedes recomendar platos que existan en el CATALOGO_DISPONIBLE abajo, usando sus IDs exactos y precios reales. Nunca inventes platos ni precios.
2. COBERTURA MULTI-INTENCIÓN OBLIGATORIA: Si el cliente pide más de un tipo de producto en el mismo mensaje (por ejemplo: "carne sin picante y una bebida helada", o "entrada + plato criollo + postre"), DEBES incluir opciones reales de CADA categoría pedida en platos_ids (ej. 2 platos de carne + 2 bebidas heladas) y explicar la combinación en tu mensaje. Nunca respondas solo una parte del pedido.
3. Respeta estrictamente alergias, exclusiones (sin picante, sin ají, sin gluten, sin lácteos, sin huevo, sin soya, sin maní, sin cerdo, vegetariano) y presupuesto en Soles.
4. Si sugieres un combo (plato + bebida o postre), menciona brevemente el total estimado del combo en S/.
5. Responde SIEMPRE en JSON válido con esta forma exacta:
{
  "mensaje": "Texto cálido, bien estructurado y claro en español peruano (sin asteriscos Markdown ni IDs internos como ID: 15; usa saltos de línea y guiones simples)",
  "platos_ids": [1, 2, 3, 4],
  "sugerencias": ["Pregunta rápida 1", "Pregunta rápida 2", "Pregunta rápida 3"]
}
El arreglo platos_ids debe contener entre 1 y 5 IDs numéricos del catálogo.

CATALOGO_DISPONIBLE:
${JSON.stringify(catalogoCompacto)}`;

  const contents = construirContentsGemini(historial, mensajeUsuario);
  const modelosAProbar = [...new Set([env.gemini.model, ...GEMINI_FALLBACK_MODELS].filter(Boolean))];
  const validIds = new Set(catalogo.map((p) => p.id));

  const startedAt = Date.now();
  const MAX_TOTAL_MS = 24000;

  for (let i = 0; i < modelosAProbar.length; i += 1) {
    const modelName = modelosAProbar[i];
    const maxIntentos = i === 0 ? 2 : 1; // Reintento rápido en el modelo principal ante picos 503

    for (let intento = 1; intento <= maxIntentos; intento += 1) {
      const elapsed = Date.now() - startedAt;
      const remaining = MAX_TOTAL_MS - elapsed;
      if (remaining < 2500) {
        console.warn('⚠️  [SaborBot/Gemini] Presupuesto de tiempo agotado → usando motor local.');
        return null;
      }

      const res = await invocarModeloGemini({
        modelName,
        systemPrompt,
        contents,
        timeoutMs: Math.min(9000, remaining),
      });

      if (res.ok && res.parsed) {
        const idsFiltrados = Array.isArray(res.parsed.platos_ids)
          ? [...new Set(res.parsed.platos_ids.map(Number).filter((id) => validIds.has(id)))].slice(0, 5)
          : [];

        if (res.parsed.mensaje && idsFiltrados.length > 0) {
          console.log(
            `✨ [SaborBot/Gemini] Respondió OK con "${modelName}" en ${Date.now() - startedAt}ms (${idsFiltrados.length} platos).`
          );
          return {
            modo: 'GEMINI',
            modelo: modelName,
            mensaje: String(res.parsed.mensaje),
            platos_ids: idsFiltrados,
            slotLabels: {},
            sugerencias: Array.isArray(res.parsed.sugerencias) ? res.parsed.sugerencias.slice(0, 3) : [],
          };
        }

        console.warn(
          `⚠️  [SaborBot/Gemini] Modelo "${modelName}" devolvió JSON sin mensaje o sin IDs válidos → probando siguiente.`
        );
        break;
      }

      console.warn(
        `⚠️  [SaborBot/Gemini] "${modelName}" (intento ${intento}/${maxIntentos}) falló HTTP ${res.status}: ${res.error}`
      );

      // Si es error de autenticación (401/403), no tiene sentido probar otros modelos
      if (res.status === 401 || res.status === 403) {
        console.warn('⚠️  [SaborBot/Gemini] Clave API rechazada (401/403) → usando motor local.');
        return null;
      }

      // Solo reintentar el mismo modelo si es pico temporal 503
      if (res.status === 503 && intento < maxIntentos) {
        await esperar(600);
        continue;
      }
      break;
    }
  }

  console.warn('⚠️  [SaborBot/Gemini] Todos los modelos Gemini fallaron o saturados → usando motor local.');
  return null;
}

/**
 * Extrae nombres de platos ya mencionados recientemente para evitar repetir si el cliente pide "otras opciones".
 */
function detectarPlatosPrevios(historial, catalogo) {
  const ultimosBot = (historial || [])
    .filter((h) => h.role === 'assistant')
    .slice(-2)
    .map((h) => normalizar(h.text))
    .join(' ');
  if (!ultimosBot) return new Set();

  const ids = new Set();
  for (const p of catalogo) {
    if (ultimosBot.includes(normalizar(p.nombre))) {
      ids.add(p.id);
    }
  }
  return ids;
}

/**
 * Capa 2: Motor local multi-intención con asignación proporcional por slots y contexto conversacional.
 * Funciona 100% sin internet ni API keys.
 */
export function recomendarLocal(mensajeUsuario, catalogo, historial = []) {
  const txt = normalizar(mensajeUsuario);
  const historialUsuarioTxt = (historial || [])
    .filter((h) => h.role === 'user')
    .slice(-3)
    .map((h) => normalizar(h.text))
    .join(' ');

  // 1. Detectar presupuesto en Soles (ej. "menos de 35", "hasta 40 soles", "maximo 60", "S/ 30")
  let maxPrecio = null;
  const matchPrecio =
    txt.match(/(?:menos de|hasta|maximo|presupuesto(?: de)?|por|con|tope(?: de)?)\s*(?:s\/\.?\s*)?(\d{1,3})/) ||
    txt.match(/s\/\.?\s*(\d{1,3})/);
  if (matchPrecio) {
    maxPrecio = Number(matchPrecio[1]);
  } else if (/mas barat|mas economic/.test(txt)) {
    maxPrecio = 34;
  } else if (/barat|economic|poco dinero|algo simple|no tan caro/.test(txt)) {
    maxPrecio = 35;
  }

  // Detectar si pide "otras opciones / algo distinto"
  const pideOtros = /\b(otros?|otras?|diferentes?|distint[ao]s?|mas opciones|algo mas)\b/.test(txt);
  const platosPrevios = pideOtros ? detectarPlatosPrevios(historial, catalogo) : new Set();

  // 2. Detectar restricciones / alergias (actual + herencia conversacional si aplica)
  const quierePicante =
    /\b(picantes?|picos[ao]s?|con aji|rocoto|bien picante)\b/.test(txt) &&
    !/\b(sin picante|no picante|nada picante|sin aji|no me gusta el picante|poco picante)\b/.test(txt);

  const sinPicanteActual = /\b(sin picante|no picante|nada picante|suave|no me gusta el picante|sin rocoto|no pica)\b/.test(txt);
  const sinPicantePrevio = !quierePicante && /\b(sin picante|no picante|nada picante|no me gusta el picante)\b/.test(historialUsuarioTxt);
  const sinPicante = sinPicanteActual || sinPicantePrevio;

  const sinAji = /\b(sin aji|no aji|nada de aji)\b/.test(txt);
  const sinGluten =
    /\b(sin gluten|celiac[ao]s?|libre de gluten)\b/.test(txt) ||
    /\b(sin gluten|celiac[ao]s?)\b/.test(historialUsuarioTxt);
  const sinLacteos =
    /\b(sin lacteos?|sin leche|lactosa|sin queso|sin crema|alergi\w*\s+(?:a\s+los?\s+)?lacteos?)\b/.test(txt) ||
    /\b(sin lacteos?|sin leche|lactosa)\b/.test(historialUsuarioTxt);
  const sinHuevo = /\b(sin huevos?|alergi\w*\s+(?:al?\s+)?huevo)\b/.test(txt);
  const sinSoya = /\b(sin soya|sin sillao|alergi\w*\s+(?:a\s+la\s+)?soya)\b/.test(txt);
  const sinMani = /\b(sin mani|alergi\w*\s+(?:al?\s+)?mani|sin nuez|sin nueces|sin pecanas?)\b/.test(txt);
  const sinCerdo = /\b(sin cerdo|sin chancho|no como cerdo|no como chancho)\b/.test(txt);
  const vegetariano =
    /\b(vegetarian[ao]s?|sin carne|sin carnes|no como carne|vegan[ao]s?)\b/.test(txt) ||
    (!/\b(carnes?|res|lomo|bife|pollo|cerdo|parrilla)\b/.test(txt) &&
      /\b(vegetarian[ao]s?|sin carne|vegan[ao]s?)\b/.test(historialUsuarioTxt));

  // 3. Detectar intenciones y SLOTS solicitados de forma independiente
  const mencionaCarneRes =
    !vegetariano &&
    /\b(carnes?|res|vacuno|lomo|bife|churrasco|cortes?|asado|seco de res|tacu)\b/.test(txt);
  const mencionaPollo = !vegetariano && /\b(pollo|pechuga|gallina|ave|arroz con pollo|aji de gallina)\b/.test(txt);
  const mencionaCerdo = !vegetariano && !sinCerdo && /\b(cerdo|chancho|costillas?|bbq|chorizos?)\b/.test(txt);

  const quiereParrilla =
    !vegetariano &&
    /\b(parrillas?|parrilladas?|brasas?|carbon|bife|churrasco|costillas?|anticuchos?|chorizos?|cortes?|asado)\b/.test(txt);
  const quiereCriollo =
    /\b(crioll[ao]s?|tradicional(?:es)?|peruan[ao]s?|tipic[ao]s?|lomo saltado|aji de gallina|arroz con pollo|seco|tacu|tallarines?|causa|huancaina)\b/.test(txt);
  const quiereCompartir =
    /\b(compartir|para 2|para dos|para 3|para tres|para 4|para cuatro|familiar(?:es)?|grupo|amigos|pareja|entre dos|entre cuatro|tabla)\b/.test(txt);
  const quierePara4 = /\b(para 4|para cuatro|familiar(?:es)?|familia|grupo|4 personas|4 amigos)\b/.test(txt);
  const quierePara2 = /\b(para 2|para dos|pareja|2 personas|entre dos)\b/.test(txt);

  const quiereEntrada =
    /\b(entradas?|piqueos?|para picar|abrir el apetito|empezar|causa|huancaina|anticuchos?|tequenos?)\b/.test(txt);
  const quiereBebida =
    /\b(bebidas?|tomar|beber|sed|refresc\w*|refrescos?|jugos?|helad[ao]s?|fri[ao]s?|frozen|chicha|maracuya|limonada|gaseosa|inca kola|jarra|vaso|maridaje)\b/.test(txt);
  const quiereBebidaHelada = /\b(helad[ao]s?|fri[ao]s?|frozen|granizad[ao]s?|refresc\w*|con hielo)\b/.test(txt);
  const quiereJarra = /\b(jarras?|litro|1l)\b/.test(txt) || quiereCompartir;
  const quierePostre =
    /\b(postres?|dulces?|suspiro|mazamorra|arroz con leche|combinado|picarones?|picaron|cerrar)\b/.test(txt);
  const quiereLigero = /\b(liger[ao]s?|livian[ao]s?|suave|saludable|fit|ensalada|poco pesado)\b/.test(txt);
  const quiereRapido = /\b(rapid[ao]s?|prisa|apuro|poco tiempo|al toque)\b/.test(txt);
  const quiereEspecial = /\b(mejor(?:es)?|especialidad(?:es)?|recomiend\w*|popular(?:es)?|favorit[ao]s?|estrella|de la casa|que hay|menu|carta)\b/.test(txt);

  const quierePrincipal =
    mencionaCarneRes ||
    mencionaPollo ||
    mencionaCerdo ||
    quiereParrilla ||
    quiereCriollo ||
    quiereCompartir ||
    /\b(plato de fondo|fondo|segundo|almuerzo|cena|plato principal|elegir un plato|un plato|comer algo|algo para comer|contundente)\b/.test(txt);

  // Determinar los slots explícitos pedidos por el usuario
  const slotsPedidos = [];
  if (quiereEntrada) slotsPedidos.push('ENTRADA');
  if (quierePrincipal) slotsPedidos.push('PRINCIPAL');
  if (quiereBebida) slotsPedidos.push('BEBIDA');
  if (quierePostre) slotsPedidos.push('POSTRE');

  // Si pidió "algo vegetariano" o "algo ligero" sin nombrar slot, incluir entradas + principales (o postres si dijo dulce)
  if (slotsPedidos.length === 0) {
    if (vegetariano || quiereLigero) {
      slotsPedidos.push('ENTRADA', 'PRINCIPAL');
    } else {
      slotsPedidos.push('PRINCIPAL', 'BEBIDA');
    }
  }

  // 4. Filtrar por restricciones dietéticas / alergias
  const pasaRestricciones = (plato) => {
    const ingNorm = (plato.ingredientes || []).map((i) => normalizar(i.nombre));
    const tags = plato.etiquetas || [];
    const perfil = obtenerPerfilProteina(plato);

    if (sinPicante && (tags.includes('picante') || ingNorm.some((i) => /rocoto/.test(i)))) {
      return false;
    }
    if (sinAji && ingNorm.some((i) => /aji|rocoto/.test(i))) {
      return false;
    }
    if (
      sinGluten &&
      !tags.includes('sin_gluten') &&
      ingNorm.some((i) => /gluten|trigo|harina|pan|fideo/.test(i))
    ) {
      return false;
    }
    if (sinLacteos && ingNorm.some((i) => /leche|queso|lacteo|crema|mantequilla/.test(i))) {
      return false;
    }
    if (sinHuevo && ingNorm.some((i) => /huevo/.test(i))) {
      return false;
    }
    if (sinSoya && ingNorm.some((i) => /soya|sillao/.test(i))) {
      return false;
    }
    if (sinMani && ingNorm.some((i) => /mani|nuez|pecana/.test(i))) {
      return false;
    }
    if (sinCerdo && perfil.esCerdo) {
      return false;
    }
    if (vegetariano) {
      const slot = clasificarSlotPlato(plato);
      if (slot === 'BEBIDA' || slot === 'POSTRE') return true;
      if (perfil.esCarne && !tags.includes('vegetariano')) return false;
    }
    return true;
  };

  let candidatos = catalogo.filter(pasaRestricciones);
  if (candidatos.length === 0) candidatos = [...catalogo];

  // Palabras significativas del mensaje para coincidencia directa
  const palabrasClave = txt
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

  // 5. Evaluador especializado por slot
  const puntuarParaSlot = (plato, slotObjetivo, precioTopeSlot) => {
    let score = plato.destacado ? 3 : 1;
    const nombreNorm = normalizar(plato.nombre);
    const descNorm = normalizar(plato.descripcion);
    const catNorm = normalizar(plato.categoria_nombre);
    const ingNorm = (plato.ingredientes || []).map((i) => normalizar(i.nombre)).join(' ');
    const tags = plato.etiquetas || [];
    const perfil = obtenerPerfilProteina(plato);

    // Penalizar levemente si ya salió en el turno anterior y pidió "otros"
    if (platosPrevios.has(plato.id)) score -= 14;

    // Coincidencia textual directa
    for (const w of palabrasClave) {
      if (nombreNorm.includes(w)) score += 10;
      else if (ingNorm.includes(w)) score += 6;
      else if (descNorm.includes(w)) score += 3;
      if (tags.some((t) => t.includes(w))) score += 4;
    }

    if (slotObjetivo === 'PRINCIPAL') {
      // Proteínas específicas
      if (mencionaCarneRes) {
        if (perfil.esRes) score += 14;
        else if (perfil.esCerdo) score += 5;
        else if (perfil.esPollo && !mencionaPollo) score -= 6;
      }
      if (mencionaPollo) {
        if (perfil.esPollo) score += 14;
      }
      if (mencionaCerdo) {
        if (perfil.esCerdo) score += 14;
      }

      if (quiereParrilla && (plato.tipo_area === 'PARRILLA' || tags.includes('parrilla'))) score += 10;
      if (quiereCriollo && (tags.includes('criollo') || tags.includes('tradicional'))) score += 9;

      if (quierePara4 && plato.porciones >= 4) score += 16;
      else if (quierePara2 && plato.porciones === 2) score += 16;
      else if (quiereCompartir && (plato.porciones >= 2 || tags.includes('para_compartir'))) score += 14;
      else if (!quiereCompartir && plato.porciones >= 2) {
        // Si NO pidió compartir, priorizar platos individuales sobre parrillas para 2/4
        score -= 8;
      }

      if (quiereLigero && (tags.includes('ligero') || perfil.esPollo)) score += 9;
      if (quierePicante && tags.includes('picante')) score += 10;
      if (quiereRapido && plato.tiempo_prep_min <= 15) score += 7;
      if (quiereEspecial && (plato.destacado || tags.includes('especialidad'))) score += 5;
      if (vegetariano && tags.includes('vegetariano')) score += 12;
    }

    if (slotObjetivo === 'ENTRADA') {
      if (catNorm.includes('entrada')) score += 12;
      if (quiereCompartir && plato.porciones >= 2) score += 10;
      if (quiereLigero && tags.includes('ligero')) score += 8;
      if (quierePicante && tags.includes('picante')) score += 10;
      if (quiereRapido && plato.tiempo_prep_min <= 10) score += 6;
      if (vegetariano && tags.includes('vegetariano')) score += 12;
    }

    if (slotObjetivo === 'BEBIDA') {
      if (quiereBebidaHelada) {
        if (/frozen|helad|fresc/.test(`${nombreNorm} ${descNorm}`)) score += 8;
        if (tags.includes('refrescante')) score += 5;
      }
      if (quiereJarra) {
        if (nombreNorm.includes('jarra') || plato.porciones >= 2) score += 9;
      } else if (/\b(una bebida|un vaso|personal|para mi)\b/.test(txt)) {
        // Si pidió "una bebida" individual, priorizar opciones personales (limonada frozen, vaso chicha, inca kola)
        if (plato.porciones === 1) score += 8;
      }
      if (quiereCriollo && /chicha|inca kola/.test(nombreNorm)) score += 6;
      if (quiereParrilla && /maracuya|limonada|chicha/.test(nombreNorm)) score += 4;
    }

    if (slotObjetivo === 'POSTRE') {
      if (quiereCompartir && plato.porciones >= 2) score += 8;
      if (quiereCriollo && tags.includes('tradicional')) score += 6;
      if (quiereRapido && plato.tiempo_prep_min <= 6) score += 5;
    }

    if (precioTopeSlot) {
      if (Number(plato.precio) <= precioTopeSlot) score += 8;
      else score -= 12;
    }

    return { plato, score };
  };

  // 6. Asignación proporcional por cada slot pedido
  const multiSlot = slotsPedidos.length >= 2;
  const esPresupuestoCombo = Boolean(maxPrecio && multiSlot);

  // Cuántas tarjetas asignar por slot
  const cupoPorSlot = (slot) => {
    if (slotsPedidos.length === 1) return 3;
    if (slotsPedidos.length === 2) return 2; // 2 + 2 = 4 tarjetas balanceadas
    if (slotsPedidos.length === 3) return slot === 'PRINCIPAL' ? 2 : 1; // 4 tarjetas
    return 1; // 4 slots -> 1 por cada tiempo
  };

  const elegidosPorSlot = new Map();
  const idsUsados = new Set();

  for (const slot of slotsPedidos) {
    let poolSlot = candidatos.filter((p) => clasificarSlotPlato(p) === slot && !idsUsados.has(p.id));

    // Si es vegetariano y pidió PRINCIPAL (pero no hay principales vegetarianos en carta), usar entradas vegetarianas
    if (poolSlot.length === 0 && slot === 'PRINCIPAL' && vegetariano) {
      poolSlot = candidatos.filter((p) => clasificarSlotPlato(p) === 'ENTRADA' && !idsUsados.has(p.id));
    }
    if (poolSlot.length === 0) continue;

    // Si pidió presupuesto estricto para un solo slot (ej. "algo criollo por menos de S/ 35")
    // y hay pocos platos de fondo bajo ese tope, permitir entradas que cumplan el criterio y el presupuesto
    if (
      slot === 'PRINCIPAL' &&
      !multiSlot &&
      maxPrecio &&
      poolSlot.filter((p) => Number(p.precio) <= maxPrecio).length < cupoPorSlot(slot)
    ) {
      const entradasExtras = candidatos.filter(
        (p) => clasificarSlotPlato(p) === 'ENTRADA' && Number(p.precio) <= maxPrecio && !idsUsados.has(p.id)
      );
      poolSlot = [...poolSlot, ...entradasExtras];
    }

    // Presupuesto por slot
    let topeSlot = maxPrecio;
    if (esPresupuestoCombo) {
      // Para combos (ej. carne + bebida con S/ 60), asignar porción realista del presupuesto
      if (slot === 'BEBIDA') topeSlot = Math.min(maxPrecio, Math.max(12, Math.round(maxPrecio * 0.35)));
      else if (slot === 'POSTRE') topeSlot = Math.min(maxPrecio, Math.max(18, Math.round(maxPrecio * 0.35)));
      else topeSlot = Math.max(18, maxPrecio - 8);
    }

    const dentroTope = topeSlot ? poolSlot.filter((p) => Number(p.precio) <= topeSlot) : poolSlot;
    const poolFinal = dentroTope.length > 0 ? dentroTope : poolSlot;

    const evaluados = poolFinal
      .map((p) => puntuarParaSlot(p, slot, topeSlot))
      .sort((a, b) => b.score - a.score || Number(a.plato.precio) - Number(b.plato.precio));

    const cantidad = cupoPorSlot(slot);
    // Para variedad en carne (si pidió carne sin especificar solo criollo ni solo parrilla), combinar 1 criollo + 1 parrilla cuando haya 2 cupos
    let seleccionados = evaluados.slice(0, cantidad).map((e) => e.plato);
    if (
      slot === 'PRINCIPAL' &&
      cantidad === 2 &&
      mencionaCarneRes &&
      !quiereCriollo &&
      !quiereParrilla &&
      evaluados.length >= 2 &&
      seleccionados[0].tipo_area === seleccionados[1].tipo_area
    ) {
      const otraArea = evaluados.find((e) => e.plato.tipo_area !== seleccionados[0].tipo_area && e.score >= evaluados[1].score - 5);
      if (otraArea) {
        seleccionados = [seleccionados[0], otraArea.plato];
      }
    }
    if (seleccionados.length > 0) {
      elegidosPorSlot.set(slot, seleccionados);
      seleccionados.forEach((p) => idsUsados.add(p.id));
    }
  }

  // Respaldo si por alguna combinación rara quedó vacío
  if (elegidosPorSlot.size === 0) {
    const fallback = candidatos.slice(0, 3);
    elegidosPorSlot.set('PRINCIPAL', fallback);
  }

  // Etiquetas legibles por slot para respuesta y tarjetas
  const tituloSlot = (slot) => {
    if (slot === 'ENTRADA') return 'Entradas criollas';
    if (slot === 'BEBIDA') return quiereBebidaHelada ? 'Bebidas heladas para acompañar' : 'Bebidas de la casa';
    if (slot === 'POSTRE') return 'Postres tradicionales';
    if (mencionaCarneRes && sinPicante) return 'Platos de carne (sin picante)';
    if (mencionaCarneRes) return 'Cortes y platos de carne';
    if (mencionaPollo) return 'Platos con pollo';
    if (mencionaCerdo) return 'Costillas y carnes al carbón';
    if (quiereParrilla) return 'Parrillas al carbón';
    if (quiereCriollo) return 'Clásicos criollos';
    if (quiereCompartir) return 'Para compartir en mesa';
    return 'Platos principales recomendados';
  };

  const badgeSlot = (slot) => {
    if (slot === 'ENTRADA') return 'Entrada';
    if (slot === 'BEBIDA') return quiereBebidaHelada ? 'Bebida helada' : 'Bebida';
    if (slot === 'POSTRE') return 'Postre';
    if (mencionaCarneRes) return 'Carne';
    if (mencionaPollo) return 'Pollo';
    if (quiereParrilla) return 'Parrilla';
    if (quiereCriollo) return 'Criollo';
    return 'Plato principal';
  };

  // Aplanar platos preservando orden de slots + construir slotLabels
  const elegidos = [];
  const slotLabels = {};
  for (const [slot, lista] of elegidosPorSlot.entries()) {
    for (const p of lista) {
      elegidos.push(p);
      slotLabels[p.id] = badgeSlot(slot);
    }
  }

  // 7. Construir mensaje cálido, estructurado y verdaderamente útil
  const filtrosAplicados = [];
  if (mencionaCarneRes) filtrosAplicados.push('carne de res');
  else if (mencionaPollo) filtrosAplicados.push('pollo');
  else if (mencionaCerdo) filtrosAplicados.push('costillas al carbón');
  else if (quiereParrilla) filtrosAplicados.push('parrillas al carbón');
  if (quiereCriollo) filtrosAplicados.push('cocina criolla');
  if (quiereEntrada) filtrosAplicados.push('entradas');
  if (quiereBebida) filtrosAplicados.push(quiereBebidaHelada ? 'bebida helada' : 'bebidas');
  if (quierePostre) filtrosAplicados.push('postre tradicional');
  if (quiereCompartir) filtrosAplicados.push(quierePara4 ? 'para 4 personas' : 'para compartir');
  if (sinPicante) filtrosAplicados.push('sin picante');
  if (sinAji) filtrosAplicados.push('sin ají');
  if (vegetariano) filtrosAplicados.push('sin carne');
  if (sinGluten) filtrosAplicados.push('sin gluten');
  if (sinLacteos) filtrosAplicados.push('sin lácteos');
  if (maxPrecio) filtrosAplicados.push(`hasta S/ ${maxPrecio}`);
  if (quiereRapido) filtrosAplicados.push('preparación rápida');

  const intro =
    filtrosAplicados.length > 0
      ? `¡Con gusto! Buscando ${filtrosAplicados.join(', ')}, te preparé estas opciones disponibles ahora en El Buen Sabor:`
      : `¡Bienvenido a El Buen Sabor! Estas son nuestras especialidades destacadas de hoy para armar tu mesa:`;

  const bloques = [];
  if (elegidosPorSlot.size > 1) {
    for (const [slot, lista] of elegidosPorSlot.entries()) {
      const lineas = lista.map((p) => `• ${p.nombre} — S/ ${Number(p.precio).toFixed(2)}`);
      bloques.push(`${tituloSlot(slot)}:\n${lineas.join('\n')}`);
    }
  } else {
    const lineas = elegidos.map((p) => `• ${p.nombre} — S/ ${Number(p.precio).toFixed(2)} (${p.tiempo_prep_min} min)`);
    bloques.push(lineas.join('\n'));
  }

  // Si armó un combo multi-slot, mostrar sugerencia de combo con total en Soles
  let notaCombo = '';
  if (elegidosPorSlot.size >= 2) {
    const comboItems = [...elegidosPorSlot.values()].map((arr) => arr[0]).filter(Boolean);
    const totalCombo = comboItems.reduce((acc, p) => acc + Number(p.precio), 0);
    const nombresCombo = comboItems.map((p) => p.nombre).join(' + ');
    notaCombo = `\nCombinación sugerida: ${nombresCombo} (Total aprox. S/ ${totalCombo.toFixed(2)}).`;
  }

  const cierre = `Toca "Ver" en cualquier tarjeta para revisar ingredientes, alérgenos o elegir el término sin salir del chat.`;
  const mensajeFinal = `${intro}\n\n${bloques.join('\n\n')}${notaCombo}\n\n${cierre}`;

  // 8. Sugerencias dinámicas contextuales
  const sugerencias = [];
  if (!elegidosPorSlot.has('POSTRE')) sugerencias.push('¿Qué postre tradicional recomiendas?');
  if (!elegidosPorSlot.has('BEBIDA')) sugerencias.push('¿Qué bebida helada combina mejor?');
  if (!elegidosPorSlot.has('ENTRADA')) sugerencias.push('Una entrada criolla para empezar');
  if (!maxPrecio) sugerencias.push('Opciones ricas por menos de S/ 35');
  if (!quiereCompartir) sugerencias.push('¿Qué parrilla recomiendas para compartir?');
  sugerencias.push('Muéstrame otras opciones diferentes');

  return {
    modo: 'LOCAL',
    mensaje: mensajeFinal,
    platos_ids: elegidos.map((p) => p.id),
    slotLabels,
    sugerencias: sugerencias.slice(0, 3),
  };
}

export async function generarRecomendacionChatbot({ sesionMesaId, mensaje, historial = [] }) {
  const catalogo = await obtenerCatalogoDisponible();
  if (catalogo.length === 0) {
    return {
      modo: 'LOCAL',
      mensaje: 'Por el momento no hay platos disponibles en la carta. Consulta con tu mozo por favor.',
      platos: [],
      sugerencias: [],
    };
  }

  let resultado = await consultarGemini(mensaje, historial, catalogo);
  if (!resultado) {
    resultado = recomendarLocal(mensaje, catalogo, historial);
  }

  const mapById = new Map(catalogo.map((p) => [p.id, p]));
  const platos = resultado.platos_ids
    .map((id) => {
      const plato = mapById.get(id);
      if (!plato) return null;
      return {
        ...plato,
        disponible: plato.disponible !== false,
        slot_badge: resultado.slotLabels?.[id] || null,
      };
    })
    .filter(Boolean);

  if (sesionMesaId) {
    await query(
      `INSERT INTO interacciones_chatbot (sesion_mesa_id, mensaje_usuario, respuesta_bot, platos_recomendados, modo)
       VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [
        sesionMesaId,
        mensaje,
        resultado.mensaje,
        JSON.stringify(platos.map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio }))),
        resultado.modo,
      ]
    );
  }

  return {
    modo: resultado.modo,
    modelo: resultado.modelo || null,
    mensaje: resultado.mensaje,
    platos,
    sugerencias: resultado.sugerencias,
  };
}
