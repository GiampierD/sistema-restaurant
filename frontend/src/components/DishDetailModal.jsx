import { useEffect, useState } from 'react';
import { X, Clock, Users, AlertTriangle, Flame, Plus, Minus, ShoppingBag } from 'lucide-react';
import { formatSoles, TERMINOS_COCCION, GUARNICIONES_PARRILLA } from '../utils/format.js';
import DishImage from './DishImage.jsx';

export default function DishDetailModal({ plato, onClose, onAdd }) {
  const [cantidad, setCantidad] = useState(1);
  const [termino, setTermino] = useState('TRES_CUARTOS');
  const [guarnicion, setGuarnicion] = useState(GUARNICIONES_PARRILLA[0]);
  const [notas, setNotas] = useState('');

  useEffect(() => {
    if (!plato) return;
    setCantidad(1);
    setTermino(plato.permite_termino ? 'TRES_CUARTOS' : '');
    setGuarnicion(plato.permite_termino ? GUARNICIONES_PARRILLA[0] : '');
    setNotas('');
  }, [plato?.id]);

  if (!plato) return null;

  const disponible = plato.disponible !== false;
  const ingredientes = Array.isArray(plato.ingredientes) ? plato.ingredientes : [];
  const alergenos = ingredientes.filter((i) => i?.es_alergeno);
  const otrosIngredientes = ingredientes.filter((i) => !i?.es_alergeno);
  const etiquetasNorm = (Array.isArray(plato.etiquetas) ? plato.etiquetas : [])
    .map((et, idx) => {
      if (typeof et === 'string') return { key: `${et}-${idx}`, nombre: et };
      if (et && typeof et === 'object' && et.nombre) return { key: et.id || `${et.nombre}-${idx}`, nombre: et.nombre };
      return null;
    })
    .filter(Boolean);

  const handleAgregar = () => {
    onAdd(plato, {
      cantidad,
      termino_coccion: plato.permite_termino ? termino : null,
      guarnicion: plato.permite_termino ? guarnicion : null,
      notas_plato: notas,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Cabecera fotográfica */}
        <div className="relative h-60 w-full bg-[#171412]">
          <DishImage
            src={plato.imagen_url}
            alt={plato.nombre}
            fallbackText={plato.nombre}
            eager
            className="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171412]/90 via-[#171412]/25 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 rounded-full bg-[#171412]/70 p-2 text-white backdrop-blur-xs transition hover:bg-[#171412]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="absolute right-5 bottom-4 left-5 text-[#FAF7F2]">
            <span className="inline-block rounded-full bg-[#B8863B] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#171412]">
              {plato.categoria_nombre}
            </span>
            <h2 className="font-display mt-1.5 text-3xl font-semibold leading-tight">
              {plato.nombre}
            </h2>
          </div>
        </div>

        {/* Cuerpo */}
        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EAE0] pb-4">
            <div>
              <p className="tabular-nums text-2xl font-extrabold text-[#7C1D24]">
                {formatSoles(plato.precio)}
              </p>
              <p className="text-[11px] text-stone-400">Precio incluye IGV (18%)</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-600">
              <span className="flex items-center gap-1 rounded-full bg-[#FAF7F2] px-3 py-1 ring-1 ring-[#E8E1D7]">
                <Clock className="h-3.5 w-3.5 text-[#B8863B]" />
                {plato.tiempo_prep_min} min
              </span>
              <span className="flex items-center gap-1 rounded-full bg-[#FAF7F2] px-3 py-1 ring-1 ring-[#E8E1D7]">
                <Users className="h-3.5 w-3.5 text-[#B8863B]" />
                {plato.porciones === 1 ? '1 pers.' : `Para ${plato.porciones}`}
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-stone-600">{plato.descripcion}</p>

          {etiquetasNorm.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {etiquetasNorm.map((et) => (
                <span
                  key={et.key}
                  className="rounded-full bg-[#F6ECDA]/80 px-3 py-0.5 text-[11px] font-bold text-[#9A6E2D]"
                >
                  #{et.nombre.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
          )}

          {ingredientes.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                Ingredientes
              </p>
              <div className="flex flex-wrap gap-1.5">
                {otrosIngredientes.map((ing, idx) => (
                  <span
                    key={ing.id || `${ing.nombre}-${idx}`}
                    className="rounded-lg border border-[#E8E1D7] bg-white px-2.5 py-1 text-xs text-stone-700"
                  >
                    {ing.nombre}
                  </span>
                ))}
              </div>
              {alergenos.length > 0 && (
                <div className="mt-2 rounded-xl border border-[#E6CFA3] bg-[#FBF4E6] p-3">
                  <div className="mb-0.5 flex items-center gap-1.5 text-xs font-bold text-[#9A6518]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Alérgenos presentes:
                  </div>
                  <p className="text-xs text-[#7D5214]">
                    {alergenos.map((a) => a.nombre).join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}

          {plato.permite_termino && (
            <div className="space-y-3 rounded-2xl border border-[#E9C6C8] bg-[#FBF2F2]/60 p-4">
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

          <div className="flex items-center gap-3 pt-2">
            <div className="flex items-center rounded-full border border-[#DFD7CB] bg-[#FAF7F2]">
              <button
                type="button"
                onClick={() => setCantidad((c) => Math.max(1, c - 1))}
                className="p-2.5 text-stone-700 hover:text-[#7C1D24]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="tabular-nums w-8 text-center text-sm font-extrabold">{cantidad}</span>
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
              disabled={!disponible}
              onClick={handleAgregar}
              className="tabular-nums flex flex-1 items-center justify-center gap-2 rounded-full bg-[#7C1D24] px-5 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#5C141A] disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              <ShoppingBag className="h-4 w-4 text-[#D5AB67]" />
              {disponible
                ? `Agregar · ${formatSoles(plato.precio * cantidad)}`
                : 'Agotado hoy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
