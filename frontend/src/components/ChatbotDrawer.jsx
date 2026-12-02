import { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  X,
  Send,
  Plus,
  Minus,
  Eye,
  ArrowLeft,
  Clock,
  Users,
  AlertTriangle,
  Flame,
  ShoppingBag,
  Check,
} from 'lucide-react';
import { clienteApi, extractErrorMessage } from '../api/client.js';
import { formatSoles, TERMINOS_COCCION, GUARNICIONES_PARRILLA } from '../utils/format.js';
import DishImage from './DishImage.jsx';
import { SaborBotMiniAvatar } from './SaborBotFab.jsx';

const SUGERENCIAS_INICIALES = [
  'Algo de carne sin picante y una bebida helada',
  '¿Qué parrilla recomiendas para compartir?',
  'Algo criollo por menos de S/ 35',
  'Un postre tradicional y una bebida',
];

function normalizarEtiquetas(etiquetas) {
  if (!Array.isArray(etiquetas)) return [];
  return etiquetas
    .map((et, idx) => {
      if (typeof et === 'string') return { key: `${et}-${idx}`, nombre: et };
      if (et && typeof et === 'object' && et.nombre) return { key: et.id || `${et.nombre}-${idx}`, nombre: et.nombre };
      return null;
    })
    .filter(Boolean);
}

export default function ChatbotDrawer({
  open,
  onClose,
  onAddDish,
  cartCount = 0,
  onOpenCheckout,
}) {
  const [mensajes, setMensajes] = useState([
    {
      role: 'assistant',
      text: '¡Bienvenido a El Buen Sabor! Soy SaborBot, tu concierge gastronómico. Pídeme combinaciones completas —por ejemplo carne sin picante + bebida helada, opciones por presupuesto, alergias o parrillas para compartir— y te mostraré lo disponible hoy.',
      platos: [],
      sugerencias: SUGERENCIAS_INICIALES,
      modo: null,
    },
  ]);
  const [input, setInput] = useState('');
  const [enviando, setEnviando] = useState(false);

  // Detalle del plato INTEGRADO dentro del chatbot (sin salir del chat)
  const [platoDetalle, setPlatoDetalle] = useState(null);
  const [detalleRequiereTerminoHint, setDetalleRequiereTerminoHint] = useState(false);
  const [cantidad, setCantidad] = useState(1);
  const [termino, setTermino] = useState('TRES_CUARTOS');
  const [guarnicion, setGuarnicion] = useState(GUARNICIONES_PARRILLA[0]);
  const [notas, setNotas] = useState('');

  // Feedback visual instantáneo cuando se agrega un plato desde el chat
  const [agregadoFlash, setAgregadoFlash] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!platoDetalle) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [mensajes, open, platoDetalle]);

  useEffect(() => {
    if (!platoDetalle) return;
    setCantidad(1);
    setTermino(platoDetalle.permite_termino ? 'TRES_CUARTOS' : '');
    setGuarnicion(platoDetalle.permite_termino ? GUARNICIONES_PARRILLA[0] : '');
    setNotas('');
  }, [platoDetalle?.id]);

  if (!open) return null;

  const mostrarConfirmacionAgregado = (plato) => {
    setAgregadoFlash({ id: plato.id, nombre: plato.nombre });
    setTimeout(() => {
      setAgregadoFlash((cur) => (cur?.id === plato.id ? null : cur));
    }, 2600);
  };

  const abrirDetalleInterno = (plato, requiereTermino = false) => {
    setDetalleRequiereTerminoHint(requiereTermino);
    setPlatoDetalle(plato);
  };

  const handleAgregarDirecto = (plato) => {
    if (plato.permite_termino) {
      // Abrir personalización de término DENTRO del chatbot sin salir
      abrirDetalleInterno(plato, true);
      return;
    }
    onAddDish(plato);
    mostrarConfirmacionAgregado(plato);
  };

  const handleAgregarDesdeDetalle = () => {
    if (!platoDetalle) return;
    onAddDish(platoDetalle, {
      cantidad,
      termino_coccion: platoDetalle.permite_termino ? termino : null,
      guarnicion: platoDetalle.permite_termino ? guarnicion : null,
      notas_plato: notas,
    });
    const agregado = platoDetalle;
    setPlatoDetalle(null);
    setDetalleRequiereTerminoHint(false);
    mostrarConfirmacionAgregado(agregado);
  };

  const enviarMensaje = async (texto) => {
    const clean = (texto ?? input).trim();
    if (!clean || enviando) return;

    const historial = mensajes.slice(-6).map((m) => ({
      role: m.role,
      text: String(m.text || '').slice(0, 1000),
    }));
    setMensajes((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setEnviando(true);

    try {
      const { data } = await clienteApi.post('/chatbot/recomendar', {
        mensaje: clean,
        historial,
      });
      setMensajes((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.mensaje,
          platos: data.platos || [],
          sugerencias: data.sugerencias || [],
          modo: data.modo,
        },
      ]);
    } catch (err) {
      setMensajes((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: extractErrorMessage(err, 'No pude consultar las recomendaciones en este momento.'),
          platos: [],
          sugerencias: SUGERENCIAS_INICIALES.slice(0, 2),
        },
      ]);
    } finally {
      setEnviando(false);
    }
  };

  const ingredientesDetalle = Array.isArray(platoDetalle?.ingredientes) ? platoDetalle.ingredientes : [];
  const alergenosDetalle = ingredientesDetalle.filter((i) => i?.es_alergeno);
  const otrosIngDetalle = ingredientesDetalle.filter((i) => !i?.es_alergeno);
  const etiquetasDetalle = normalizarEtiquetas(platoDetalle?.etiquetas);
  const disponibleDetalle = platoDetalle?.disponible !== false;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#FAF7F2] shadow-2xl sm:rounded-l-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Concierge */}
        <div className="flex items-center justify-between border-b border-stone-800 bg-[#171412] px-4 py-3.5 text-[#FAF7F2]">
          {platoDetalle ? (
            <button
              type="button"
              onClick={() => {
                setPlatoDetalle(null);
                setDetalleRequiereTerminoHint(false);
              }}
              className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-[#F6ECDA] transition hover:bg-white/15"
            >
              <ArrowLeft className="h-4 w-4 text-[#D5AB67]" />
              Volver al chat
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <SaborBotMiniAvatar size={40} />
              <div>
                <h3 className="font-display text-xl font-semibold leading-none">SaborBot</h3>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D5AB67]">
                  Concierge Gastronómico
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {cartCount > 0 && onOpenCheckout && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCheckout();
                }}
                className="flex items-center gap-1.5 rounded-full bg-[#B8863B] px-3 py-1.5 text-[11px] font-extrabold text-[#171412] transition hover:bg-[#D5AB67]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{cartCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar SaborBot"
              className="rounded-full p-1.5 text-stone-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Banner de confirmación sutil dentro del chat */}
        {agregadoFlash && !platoDetalle && (
          <div className="animate-fade-up flex items-center justify-between gap-2 border-b border-emerald-200 bg-[#ECF6F2] px-4 py-2 text-xs font-bold text-[#1E6B52]">
            <span className="flex items-center gap-1.5 truncate">
              <Check className="h-4 w-4 shrink-0" />
              Agregado al pedido: {agregadoFlash.nombre}
            </span>
            {onOpenCheckout && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCheckout();
                }}
                className="shrink-0 rounded-full bg-[#1E6B52] px-2.5 py-0.5 text-[10px] font-extrabold text-white"
              >
                Ir a pagar
              </button>
            )}
          </div>
        )}

        {/* VISTA INTEGRADA: DETALLE DEL PLATO SIN SALIR DEL CHATBOT */}
        {platoDetalle ? (
          <div className="animate-fade-up flex flex-1 flex-col overflow-hidden bg-white">
            <div className="flex-1 overflow-y-auto">
              {/* Fotografía */}
              <div className="relative h-52 w-full bg-[#171412]">
                <DishImage
                  src={platoDetalle.imagen_url}
                  alt={platoDetalle.nombre}
                  fallbackText={platoDetalle.nombre}
                  eager
                  className="h-full w-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#171412]/90 via-[#171412]/25 to-transparent" />
                <div className="absolute right-4 bottom-3.5 left-4 text-[#FAF7F2]">
                  <span className="inline-block rounded-full bg-[#B8863B] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#171412]">
                    {platoDetalle.categoria_nombre}
                  </span>
                  <h2 className="font-display mt-1 text-2xl font-semibold leading-tight">
                    {platoDetalle.nombre}
                  </h2>
                </div>
              </div>

              <div className="space-y-4 p-5">
                {detalleRequiereTerminoHint && platoDetalle.permite_termino && (
                  <div className="rounded-xl border border-[#E6CFA3] bg-[#FBF4E6] px-3.5 py-2.5 text-xs font-semibold text-[#7D5214]">
                    Elige tu término de cocción y guarnición para agregarlo a tu pedido sin salir del chat.
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EAE0] pb-3.5">
                  <div>
                    <p className="tabular-nums text-2xl font-extrabold text-[#7C1D24]">
                      {formatSoles(platoDetalle.precio)}
                    </p>
                    <p className="text-[11px] text-stone-400">Precio incluye IGV (18%)</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                    <span className="flex items-center gap-1 rounded-full bg-[#FAF7F2] px-2.5 py-1 ring-1 ring-[#E8E1D7]">
                      <Clock className="h-3.5 w-3.5 text-[#B8863B]" />
                      {platoDetalle.tiempo_prep_min} min
                    </span>
                    <span className="flex items-center gap-1 rounded-full bg-[#FAF7F2] px-2.5 py-1 ring-1 ring-[#E8E1D7]">
                      <Users className="h-3.5 w-3.5 text-[#B8863B]" />
                      {platoDetalle.porciones === 1 ? '1 pers.' : `Para ${platoDetalle.porciones}`}
                    </span>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-stone-600">{platoDetalle.descripcion}</p>

                {etiquetasDetalle.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {etiquetasDetalle.map((et) => (
                      <span
                        key={et.key}
                        className="rounded-full bg-[#F6ECDA]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#9A6E2D]"
                      >
                        #{et.nombre.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                )}

                {ingredientesDetalle.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                      Ingredientes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {otrosIngDetalle.map((ing, idx) => (
                        <span
                          key={ing.id || `${ing.nombre}-${idx}`}
                          className="rounded-lg border border-[#E8E1D7] bg-white px-2.5 py-1 text-xs text-stone-700"
                        >
                          {ing.nombre}
                        </span>
                      ))}
                    </div>
                    {alergenosDetalle.length > 0 && (
                      <div className="mt-2 rounded-xl border border-[#E6CFA3] bg-[#FBF4E6] p-2.5">
                        <div className="mb-0.5 flex items-center gap-1.5 text-xs font-bold text-[#9A6518]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Alérgenos presentes:
                        </div>
                        <p className="text-xs text-[#7D5214]">
                          {alergenosDetalle.map((a) => a.nombre).join(' · ')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {platoDetalle.permite_termino && (
                  <div className="space-y-3 rounded-2xl border border-[#E9C6C8] bg-[#FBF2F2]/60 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7C1D24]">
                      <Flame className="h-4 w-4" />
                      Personaliza tu corte al carbón
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-stone-700">
                        Término de cocción
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {TERMINOS_COCCION.map((t) => (
                          <button
                            key={t.value}
                            type="button"
                            onClick={() => setTermino(t.value)}
                            className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                              termino === t.value
                                ? 'border-[#7C1D24] bg-[#7C1D24] text-white shadow-xs'
                                : 'border-[#E8E1D7] bg-white text-stone-700 hover:border-[#7C1D24]/50'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-stone-700">
                        Guarnición preferida
                      </label>
                      <select
                        value={guarnicion}
                        onChange={(e) => setGuarnicion(e.target.value)}
                        className="w-full rounded-xl border border-[#DFD7CB] bg-white px-3 py-2 text-sm text-stone-800 focus:border-[#7C1D24] focus:outline-none"
                      >
                        {GUARNICIONES_PARRILLA.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-stone-700">
                    Indicaciones para cocina (opcional)
                  </label>
                  <input
                    type="text"
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    placeholder="Ej. Sin cebolla, ají aparte, sin hielo..."
                    maxLength={200}
                    className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm focus:border-[#7C1D24] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Footer fijo del detalle dentro del chat */}
            <div className="flex items-center gap-3 border-t border-[#E8E1D7] bg-white p-3.5">
              <div className="flex items-center rounded-full border border-[#DFD7CB] bg-[#FAF7F2]">
                <button
                  type="button"
                  onClick={() => setCantidad((c) => Math.max(1, c - 1))}
                  className="p-2.5 text-stone-700 hover:text-[#7C1D24]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="tabular-nums w-7 text-center text-sm font-extrabold">{cantidad}</span>
                <button
                  type="button"
                  onClick={() => setCantidad((c) => Math.min(20, c + 1))}
                  className="p-2.5 text-stone-700 hover:text-[#7C1D24]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={!disponibleDetalle}
                onClick={handleAgregarDesdeDetalle}
                className="tabular-nums flex flex-1 items-center justify-center gap-2 rounded-full bg-[#7C1D24] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#5C141A] disabled:bg-stone-300"
              >
                <ShoppingBag className="h-4 w-4 text-[#D5AB67]" />
                {disponibleDetalle
                  ? `Agregar · ${formatSoles(platoDetalle.precio * cantidad)}`
                  : 'Agotado hoy'}
              </button>
            </div>
          </div>
        ) : (
          /* VISTA PRINCIPAL: CONVERSACIÓN DEL CHATBOT */
          <>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {mensajes.map((m, idx) => (
                <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[92%] whitespace-pre-line rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs sm:text-sm ${
                      m.role === 'user'
                        ? 'rounded-br-sm bg-[#7C1D24] text-[#FAF7F2]'
                        : 'rounded-bl-sm border border-[#E8E1D7] bg-white text-[#171412]'
                    }`}
                  >
                    {m.modo && (
                      <div className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-[#F6ECDA] px-2.5 py-0.5 text-[10px] font-bold text-[#9A6E2D]">
                        <Sparkles className="h-3 w-3" />
                        {m.modo === 'GEMINI' ? 'IA Gemini' : 'Recomendación de la Casa'}
                      </div>
                    )}
                    <p>{m.text}</p>
                  </div>

                  {m.platos?.length > 0 && (
                    <div className="mt-2.5 w-full space-y-2">
                      {m.platos.map((plato) => {
                        const recienAgregado = agregadoFlash?.id === plato.id;
                        return (
                          <div
                            key={plato.id}
                            className="flex items-center gap-3 rounded-2xl border border-[#E8E1D7] bg-white p-2.5 shadow-2xs transition hover:border-[#D5AB67]"
                          >
                            <button
                              type="button"
                              onClick={() => abrirDetalleInterno(plato, false)}
                              className="shrink-0 overflow-hidden rounded-xl focus:outline-none"
                            >
                              <DishImage
                                src={plato.imagen_url}
                                alt={plato.nombre}
                                fallbackText={plato.nombre}
                                eager
                                className="h-16 w-16 rounded-xl"
                              />
                            </button>
                            <div
                              onClick={() => abrirDetalleInterno(plato, false)}
                              className="min-w-0 flex-1 cursor-pointer"
                            >
                              {plato.slot_badge && (
                                <span className="mb-0.5 inline-block rounded-full bg-[#F6ECDA] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#9A6E2D]">
                                  {plato.slot_badge}
                                </span>
                              )}
                              <p className="truncate font-display text-base font-semibold text-[#171412]">
                                {plato.nombre}
                              </p>
                              <p className="text-[11px] text-stone-400">
                                {plato.categoria_nombre} · {plato.tiempo_prep_min} min
                              </p>
                              <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#7C1D24]">
                                {formatSoles(plato.precio)}
                              </p>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAgregarDirecto(plato)}
                                className={`flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-white transition ${
                                  recienAgregado
                                    ? 'bg-[#1E6B52]'
                                    : 'bg-[#7C1D24] hover:bg-[#5C141A]'
                                }`}
                              >
                                {recienAgregado ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    Listo
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3.5 w-3.5" />
                                    {plato.permite_termino ? 'Elegir' : 'Agregar'}
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => abrirDetalleInterno(plato, false)}
                                className="flex items-center justify-center gap-1 rounded-full border border-[#E8E1D7] px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition hover:border-[#B8863B] hover:bg-[#FAF7F2] hover:text-[#171412]"
                              >
                                <Eye className="h-3 w-3" />
                                Ver
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {m.sugerencias?.length > 0 && idx === mensajes.length - 1 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.sugerencias.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          disabled={enviando}
                          onClick={() => enviarMensaje(sug)}
                          className="rounded-full border border-[#DFD1BA] bg-[#F6ECDA]/75 px-3 py-1.5 text-[11px] font-semibold text-[#7A5420] transition hover:bg-[#F6ECDA]"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {enviando && (
                <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
                  <Sparkles className="h-4 w-4 animate-spin text-[#B8863B]" />
                  SaborBot está analizando la carta para ti...
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                enviarMensaje();
              }}
              className="flex items-center gap-2 border-t border-[#E8E1D7] bg-white p-3.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ej. Carne sin picante y una bebida helada..."
                className="flex-1 rounded-full border border-[#DFD7CB] bg-[#FAF7F2] px-4 py-2.5 text-sm focus:border-[#7C1D24] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={enviando || !input.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7C1D24] text-white transition hover:bg-[#5C141A] disabled:bg-stone-300"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
