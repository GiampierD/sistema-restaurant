import { useEffect, useState, useCallback } from 'react';
import {
  ChefHat,
  Flame,
  CheckCircle2,
  Clock,
  ToggleLeft,
  ToggleRight,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import StaffLayout from '../../layouts/StaffLayout.jsx';
import { KdsSkeleton } from '../../components/Skeletons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { staffApi, publicApi, extractErrorMessage } from '../../api/client.js';
import {
  formatHora,
  minutosTranscurridos,
  TERMINO_LABEL,
  formatSoles,
} from '../../utils/format.js';

const AREAS = [
  { id: 'TODOS', label: 'Todo (Platos + Bebidas)' },
  { id: 'COCINA', label: 'Criollo' },
  { id: 'PARRILLA', label: 'Parrillas' },
  { id: 'BEBIDA', label: 'Bebidas' },
  { id: 'POSTRE', label: 'Postres' },
];

export default function CocinaPage() {
  const { token } = useAuth();
  const { socket, connected } = useSocket(token);

  const [tab, setTab] = useState('comandas'); // 'comandas' | 'stock'
  const [areaFiltro, setAreaFiltro] = useState('TODOS');
  const [pedidos, setPedidos] = useState([]);
  const [platos, setPlatos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);
  const [, setTick] = useState(0);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4500);
  }, []);

  const cargarComandas = useCallback(async () => {
    try {
      const { data } = await staffApi.get('/pedidos/cocina');
      setPedidos(data.pedidos || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const cargarCarta = useCallback(async () => {
    const { data } = await publicApi.get('/carta');
    setPlatos(data.platos || []);
  }, []);

  useEffect(() => {
    cargarComandas();
    cargarCarta();
    const timer = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, [cargarComandas, cargarCarta]);

  useEffect(() => {
    if (!socket) return;

    const onNuevo = (pedido) => {
      setPedidos((prev) => {
        const filtered = prev.filter((p) => p.id !== pedido.id);
        return [pedido, ...filtered];
      });
      showToast(`🔔 Nueva comanda pagada: Piso ${pedido.piso_numero} · ${pedido.mesa_codigo}`);
    };

    const onActualizado = (pedido) => {
      setPedidos((prev) => {
        if (pedido.estado === 'ENTREGADO' || pedido.estado === 'CANCELADO') {
          return prev.filter((p) => p.id !== pedido.id);
        }
        const exists = prev.some((p) => p.id === pedido.id);
        if (exists) return prev.map((p) => (p.id === pedido.id ? pedido : p));
        if (['PAGADO', 'EN_PREPARACION', 'LISTO'].includes(pedido.estado)) {
          return [pedido, ...prev];
        }
        return prev;
      });
    };

    const onPlatoDisp = ({ id, disponible }) => {
      setPlatos((prev) => prev.map((p) => (p.id === id ? { ...p, disponible } : p)));
    };

    socket.on('cocina:nuevo_pedido', onNuevo);
    socket.on('pedido:estado_actualizado', onActualizado);
    socket.on('plato:disponibilidad', onPlatoDisp);
    return () => {
      socket.off('cocina:nuevo_pedido', onNuevo);
      socket.off('pedido:estado_actualizado', onActualizado);
      socket.off('plato:disponibilidad', onPlatoDisp);
    };
  }, [socket, showToast]);

  const cambiarEstado = async (pedidoId, nuevoEstado) => {
    setBusyId(pedidoId);
    try {
      const { data } = await staffApi.patch(`/pedidos/${pedidoId}/estado-cocina`, {
        estado: nuevoEstado,
      });
      setPedidos((prev) => prev.map((p) => (p.id === pedidoId ? data.pedido : p)));
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleDisponibilidad = async (plato) => {
    setBusyId(`plato-${plato.id}`);
    try {
      const { data } = await staffApi.patch(`/carta/platos/${plato.id}/disponibilidad`, {
        disponible: !plato.disponible,
      });
      setPlatos((prev) =>
        prev.map((p) => (p.id === plato.id ? { ...p, disponible: data.plato.disponible } : p))
      );
      showToast(
        `${plato.nombre} marcado como ${data.plato.disponible ? 'DISPONIBLE' : 'AGOTADO'} en la carta.`
      );
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const filtrarPorArea = (lista) => {
    if (areaFiltro === 'TODOS') return lista;
    return lista.filter((p) => (p.items || []).some((it) => it.tipo_area === areaFiltro));
  };

  const colaPagados = filtrarPorArea(pedidos.filter((p) => p.estado === 'PAGADO'));
  const enPreparacion = filtrarPorArea(pedidos.filter((p) => p.estado === 'EN_PREPARACION'));
  const listos = filtrarPorArea(pedidos.filter((p) => p.estado === 'LISTO'));

  return (
    <StaffLayout
      title="Cocina KDS (Platos + Bebidas)"
      subtitle="Solo ingresan pedidos con pago confirmado"
      connected={connected}
    >
      {toast && (
        <div className="animate-fade-up mb-4 flex items-center justify-between rounded-2xl bg-[#171412] px-4 py-3 text-xs font-semibold text-[#F6ECDA] shadow-md ring-1 ring-[#B8863B]/40">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="text-xs text-stone-400 hover:text-white">
            Cerrar
          </button>
        </div>
      )}

      {/* Controles superiores */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full border border-[#E8E1D7] bg-white p-1 shadow-2xs">
          <button
            onClick={() => setTab('comandas')}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === 'comandas'
                ? 'bg-[#171412] text-[#D5AB67] shadow-xs'
                : 'text-stone-600 hover:text-[#171412]'
            }`}
          >
            <ChefHat className="h-3.5 w-3.5" />
            Comandas ({colaPagados.length + enPreparacion.length})
          </button>
          <button
            onClick={() => {
              setTab('stock');
              cargarCarta();
            }}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === 'stock'
                ? 'bg-[#171412] text-[#D5AB67] shadow-xs'
                : 'text-stone-600 hover:text-[#171412]'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            Disponibilidad ({platos.filter((p) => !p.disponible).length} agotados)
          </button>
        </div>

        <div className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
          {tab === 'comandas' &&
            AREAS.map((a) => (
              <button
                key={a.id}
                onClick={() => setAreaFiltro(a.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  areaFiltro === a.id
                    ? 'bg-[#7C1D24] text-white'
                    : 'border border-[#E8E1D7] bg-white text-stone-600 hover:border-[#B8863B]'
                }`}
              >
                {a.label}
              </button>
            ))}
          <button
            onClick={cargarComandas}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E8E1D7] bg-white px-3.5 py-1.5 text-xs font-bold text-stone-700 hover:border-[#B8863B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Actualizar
          </button>
        </div>
      </div>

      {tab === 'comandas' ? (
        loading ? (
          <KdsSkeleton />
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            {/* COLUMNA 1: NUEVOS PAGADOS */}
            <ColumnaKDS
              titulo="Nuevos Pagados (En Cola)"
              colorHeader="bg-[#171412] text-[#FAF7F2] border-b border-stone-800"
              badgeCls="bg-[#B8863B] text-[#171412]"
              count={colaPagados.length}
              pedidos={colaPagados}
              renderAccion={(p) => (
                <button
                  disabled={busyId === p.id}
                  onClick={() => cambiarEstado(p.id, 'EN_PREPARACION')}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C2541F] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#A44114] disabled:bg-stone-300"
                >
                  <Flame className="h-4 w-4" />
                  Iniciar Preparación
                </button>
              )}
            />

            {/* COLUMNA 2: EN PREPARACIÓN */}
            <ColumnaKDS
              titulo="En Preparación · Brasas y Cocina"
              colorHeader="bg-[#7C1D24] text-[#FAF7F2]"
              badgeCls="bg-[#FAF7F2]/20 text-white"
              count={enPreparacion.length}
              pedidos={enPreparacion}
              renderAccion={(p) => (
                <button
                  disabled={busyId === p.id}
                  onClick={() => cambiarEstado(p.id, 'LISTO')}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1E6B52] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#16533F] disabled:bg-stone-300"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Marcar LISTO · Avisar Piso {p.piso_numero}
                </button>
              )}
            />

            {/* COLUMNA 3: LISTOS ESPERANDO MOZO */}
            <ColumnaKDS
              titulo="Listos · Esperando Mozo"
              colorHeader="bg-[#1E6B52] text-[#FAF7F2]"
              badgeCls="bg-white/20 text-white"
              count={listos.length}
              pedidos={listos}
              renderAccion={(p) => (
                <div className="rounded-xl border border-[#BFE2D5] bg-[#ECF6F2] px-3 py-2 text-center text-xs font-bold text-[#1E6B52]">
                  Notificado a Mozo Piso {p.piso_numero} · {formatHora(p.listo_en)}
                </div>
              )}
            />
          </div>
        )
      ) : (
        /* PESTAÑA STOCK / DISPONIBILIDAD */
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {platos.map((plato) => (
            <div
              key={plato.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border bg-white p-4 shadow-2xs ${
                plato.disponible ? 'border-[#E8E1D7]' : 'border-[#E9C6C8] bg-[#FBF2F2]/50'
              }`}
            >
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  {plato.categoria_nombre}
                </span>
                <p className="truncate font-display text-lg font-semibold text-[#171412]">
                  {plato.nombre}
                </p>
                <p className="tabular-nums text-xs font-bold text-[#7C1D24]">
                  {formatSoles(plato.precio)}
                </p>
              </div>
              <button
                disabled={busyId === `plato-${plato.id}`}
                onClick={() => toggleDisponibilidad(plato)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
                  plato.disponible
                    ? 'bg-[#ECF6F2] text-[#1E6B52] ring-1 ring-[#BFE2D5] hover:bg-[#DCEFE8]'
                    : 'bg-[#7C1D24] text-white hover:bg-[#5C141A]'
                }`}
              >
                {plato.disponible ? (
                  <>
                    <ToggleRight className="h-4 w-4" /> Disponible
                  </>
                ) : (
                  <>
                    <ToggleLeft className="h-4 w-4" /> Agotado
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </StaffLayout>
  );
}

function ColumnaKDS({ titulo, colorHeader, badgeCls, count, pedidos, renderAccion }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E8E1D7] bg-[#F3EDE3]/55 shadow-2xs">
      <div className={`flex items-center justify-between px-4 py-3.5 ${colorHeader}`}>
        <h2 className="text-xs font-extrabold uppercase tracking-wider">{titulo}</h2>
        <span className={`tabular-nums rounded-full px-2.5 py-0.5 text-xs font-extrabold ${badgeCls}`}>
          {count}
        </span>
      </div>

      <div className="space-y-3 p-3.5">
        {pedidos.length === 0 ? (
          <p className="py-12 text-center text-xs font-medium text-stone-400">
            Sin comandas en esta etapa
          </p>
        ) : (
          pedidos.map((p) => {
            const mins = minutosTranscurridos(p.pagado_en || p.created_at);
            const timerColor =
              mins >= 20
                ? 'bg-[#FBF2F2] text-[#7C1D24] ring-1 ring-[#E9C6C8]'
                : mins >= 12
                ? 'bg-[#FBF4E6] text-[#9A6518] ring-1 ring-[#E6CFA3]'
                : 'bg-[#ECF6F2] text-[#1E6B52] ring-1 ring-[#BFE2D5]';

            return (
              <div
                key={p.id}
                className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[#F3EDE3] pb-2.5">
                  <div>
                    <span className="inline-block rounded-lg bg-[#171412] px-2.5 py-1 text-xs font-extrabold text-[#D5AB67]">
                      PISO {p.piso_numero} · {p.mesa_codigo}
                    </span>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-stone-500">
                      {p.codigo} {p.nombre_cliente_mesa ? `· ${p.nombre_cliente_mesa}` : ''}
                    </p>
                  </div>
                  <span
                    className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${timerColor}`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {mins} min
                  </span>
                </div>

                <ul className="space-y-2">
                  {(p.items || []).map((it) => (
                    <li key={it.id} className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs ring-1 ring-[#F0EAE0]">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-extrabold text-[#171412]">
                          {it.cantidad}x {it.plato_nombre}
                        </span>
                        <span className="rounded-full bg-[#F3EDE3] px-2 py-0.5 text-[10px] font-bold text-stone-600">
                          {it.tipo_area}
                        </span>
                      </div>
                      {(it.termino_coccion || it.guarnicion || it.notas_plato) && (
                        <p className="mt-1.5 rounded-lg bg-[#F6ECDA] px-2.5 py-1 text-[11px] font-bold text-[#7A5420]">
                          {[
                            it.termino_coccion && `Término: ${TERMINO_LABEL[it.termino_coccion]}`,
                            it.guarnicion && `Guarnición: ${it.guarnicion}`,
                            it.notas_plato && `Nota: ${it.notas_plato}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>

                {p.notas_generales && (
                  <div className="rounded-xl border border-[#E9C6C8] bg-[#FBF2F2] px-3 py-2 text-xs font-bold text-[#7C1D24]">
                    Nota general: {p.notas_generales}
                  </div>
                )}

                {renderAccion(p)}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
