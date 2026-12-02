import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  BellRing,
  ClipboardList,
  UtensilsCrossed,
  Clock,
  Users,
  Plus,
  Minus,
  Receipt,
  CheckCircle2,
  QrCode,
  X,
  AlertTriangle,
  Flame,
} from 'lucide-react';
import { useMesa } from '../../context/MesaContext.jsx';
import { publicApi, clienteApi, extractErrorMessage } from '../../api/client.js';
import { useSocket } from '../../hooks/useSocket.js';
import {
  formatSoles,
  formatHora,
  minutosTranscurridos,
  METODO_PAGO_LABEL,
  TERMINO_LABEL,
} from '../../utils/format.js';
import { BrandEmblem } from '../../components/BrandMark.jsx';
import DishImage from '../../components/DishImage.jsx';
import DishDetailModal from '../../components/DishDetailModal.jsx';
import ChatbotDrawer from '../../components/ChatbotDrawer.jsx';
import SaborBotFab from '../../components/SaborBotFab.jsx';
import CheckoutModal from '../../components/CheckoutModal.jsx';
import OrderStatusStepper from '../../components/OrderStatusStepper.jsx';
import TicketComprobanteModal from '../../components/TicketComprobanteModal.jsx';
import { MenuGridSkeleton } from '../../components/Skeletons.jsx';

const MOTIVOS_MOZO = [
  'Cubiertos o servilletas',
  'Ají o chimichurri adicional',
  'Consulta sobre mi pedido',
  'Limpieza de mesa',
];

export default function MesaClientePage() {
  const { qrToken } = useParams();
  const {
    token,
    mesa,
    restaurante,
    sesionCerradaMsg,
    ingresarPorQr,
    marcarSesionCerrada,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartTotal,
    cartCount,
  } = useMesa();

  const [tab, setTab] = useState('carta');
  const [iniciando, setIniciando] = useState(true);
  const [errorInit, setErrorInit] = useState(null);

  const [categorias, setCategorias] = useState([]);
  const [platos, setPlatos] = useState([]);
  const [etiquetas, setEtiquetas] = useState([]);
  const [catActiva, setCatActiva] = useState('TODAS');
  const [tagActivo, setTagActivo] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [misPedidos, setMisPedidos] = useState([]);
  const [platoDetalle, setPlatoDetalle] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [mozoModalOpen, setMozoModalOpen] = useState(false);
  const [mozoLoading, setMozoLoading] = useState(false);
  const [comprobanteActivoId, setComprobanteActivoId] = useState(null);
  const [toast, setToast] = useState(null);
  const [cargandoCarta, setCargandoCarta] = useState(true);
  const [cartPopping, setCartPopping] = useState(false);
  const [, setClockTick] = useState(0);
  const prevCartCountRef = useRef(0);
  const cartRef = useRef(cart);
  cartRef.current = cart;

  const showToast = useCallback((msg, tone = 'info') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 5000);
  }, []);

  const cargarCarta = useCallback(async () => {
    try {
      const { data } = await publicApi.get('/carta');
      setCategorias(data.categorias || []);
      setPlatos(data.platos || []);
      setEtiquetas(data.etiquetas || []);
    } finally {
      setCargandoCarta(false);
    }
  }, []);

  useEffect(() => {
    if (cartCount > prevCartCountRef.current) {
      setCartPopping(true);
      const t = setTimeout(() => setCartPopping(false), 360);
      prevCartCountRef.current = cartCount;
      return () => clearTimeout(t);
    }
    prevCartCountRef.current = cartCount;
    return undefined;
  }, [cartCount]);

  useEffect(() => {
    const t = setInterval(() => setClockTick((c) => c + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const cargarMisPedidos = useCallback(async () => {
    try {
      const { data } = await clienteApi.get('/pedidos/cliente/mis-pedidos');
      setMisPedidos(data.pedidos || []);
    } catch {
      // Silencioso si sesión cerró
    }
  }, []);

  useEffect(() => {
    let active = true;
    setIniciando(true);
    setErrorInit(null);
    ingresarPorQr(qrToken)
      .then(async () => {
        if (!active) return;
        await Promise.all([cargarCarta(), cargarMisPedidos()]);
      })
      .catch((err) => {
        if (active) setErrorInit(extractErrorMessage(err, 'Código QR inválido.'));
      })
      .finally(() => {
        if (active) setIniciando(false);
      });
    return () => {
      active = false;
    };
  }, [qrToken, ingresarPorQr, cargarCarta, cargarMisPedidos]);

  const { socket } = useSocket(token);

  useEffect(() => {
    if (!socket) return;

    const onPedidoActualizado = (pedidoActualizado) => {
      setMisPedidos((prev) => {
        const idx = prev.findIndex((p) => p.id === pedidoActualizado.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = pedidoActualizado;
          return next;
        }
        return [pedidoActualizado, ...prev];
      });

      const mensajes = {
        PAGADO: `Pago confirmado · Tu pedido ${pedidoActualizado.codigo} ingresó a Cocina.`,
        EN_PREPARACION: `Cocina comenzó a preparar tu pedido ${pedidoActualizado.codigo}.`,
        LISTO: `¡Tu pedido ${pedidoActualizado.codigo} está listo! Tu mozo lo lleva a tu mesa.`,
        ENTREGADO: `Pedido ${pedidoActualizado.codigo} entregado. ¡Buen provecho!`,
        CANCELADO: `El pedido ${pedidoActualizado.codigo} fue cancelado.`,
      };
      if (mensajes[pedidoActualizado.estado]) {
        showToast(
          mensajes[pedidoActualizado.estado],
          pedidoActualizado.estado === 'LISTO' || pedidoActualizado.estado === 'PAGADO'
            ? 'success'
            : 'info'
        );
      }
    };

    const onPlatoDisponibilidad = ({ id, nombre, disponible }) => {
      setPlatos((prev) => prev.map((p) => (p.id === id ? { ...p, disponible } : p)));
      if (!disponible) {
        const estaEnCarrito = cartRef.current.some((item) => item.plato_id === id);
        showToast(
          estaEnCarrito
            ? `¡Atención! "${nombre}" se agotó en cocina y está en tu carrito. Revísalo antes de pagar.`
            : `"${nombre}" se agotó en cocina.`,
          'warn'
        );
      }
    };

    const onCartaActualizada = () => cargarCarta();
    const onAlertaAtendida = (data) => showToast(data?.mensaje || 'Tu mozo ya está en camino.', 'success');
    const onSesionCerrada = (data) => marcarSesionCerrada(data?.mensaje);

    socket.on('pedido:estado_actualizado', onPedidoActualizado);
    socket.on('pago:confirmado', onPedidoActualizado);
    socket.on('plato:disponibilidad', onPlatoDisponibilidad);
    socket.on('carta:actualizada', onCartaActualizada);
    socket.on('alerta:atendida', onAlertaAtendida);
    socket.on('sesion:cerrada', onSesionCerrada);

    return () => {
      socket.off('pedido:estado_actualizado', onPedidoActualizado);
      socket.off('pago:confirmado', onPedidoActualizado);
      socket.off('plato:disponibilidad', onPlatoDisponibilidad);
      socket.off('carta:actualizada', onCartaActualizada);
      socket.off('alerta:atendida', onAlertaAtendida);
      socket.off('sesion:cerrada', onSesionCerrada);
    };
  }, [socket, cargarCarta, marcarSesionCerrada, showToast]);

  const handleLlamarMozo = async (motivo) => {
    setMozoLoading(true);
    try {
      const { data } = await clienteApi.post('/alertas/llamar-mozo', { mensaje: motivo });
      showToast(data.mensaje, 'success');
      setMozoModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'warn');
    } finally {
      setMozoLoading(false);
    }
  };

  const platosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return platos.filter((p) => {
      if (catActiva !== 'TODAS' && p.categoria_id !== Number(catActiva)) return false;
      if (tagActivo && !(p.etiquetas || []).some((e) => e.nombre === tagActivo)) return false;
      if (q) {
        if (!p.nombre.toLowerCase().includes(q) && !p.descripcion.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [platos, catActiva, tagActivo, busqueda]);

  const pedidosActivosCount = useMemo(
    () => misPedidos.filter((p) => !['ENTREGADO', 'CANCELADO'].includes(p.estado)).length,
    [misPedidos]
  );

  const hayFiltrosActivos = catActiva !== 'TODAS' || Boolean(tagActivo) || Boolean(busqueda.trim());

  const platosPorId = useMemo(() => new Map(platos.map((p) => [p.id, p])), [platos]);

  const cartInfoByPlatoId = useMemo(() => {
    const map = new Map();
    for (const item of cart) {
      const current = map.get(item.plato_id) || { totalQty: 0, items: [] };
      current.totalQty += item.cantidad;
      current.items.push(item);
      map.set(item.plato_id, current);
    }
    return map;
  }, [cart]);

  const agotadosEnCarrito = useMemo(
    () => cart.filter((item) => platosPorId.get(item.plato_id)?.disponible === false),
    [cart, platosPorId]
  );

  const calcularEstimadoPedido = useCallback(
    (pedido) => {
      const tiempos = (pedido.items || []).map(
        (it) => Number(platosPorId.get(it.plato_id)?.tiempo_prep_min) || 14
      );
      const totalEstMin = tiempos.length > 0 ? Math.max(...tiempos) : 15;
      const transcurridos = minutosTranscurridos(pedido.pagado_en || pedido.created_at);
      const restantes = Math.max(2, totalEstMin - transcurridos);
      return { totalEstMin, transcurridos, restantes };
    },
    [platosPorId]
  );

  if (iniciando) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#171412] p-6 text-[#FAF7F2]">
        <BrandEmblem size={56} variant="dark" />
        <p className="font-display mt-4 text-3xl font-semibold">El Buen Sabor</p>
        <p className="mt-1 text-xs uppercase tracking-[0.22em] text-[#D5AB67]">
          Preparando tu mesa...
        </p>
      </div>
    );
  }

  if (errorInit) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] p-6 text-center">
        <div className="max-w-md rounded-3xl border border-[#E8E1D7] bg-white p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FBF2F2] text-[#7C1D24]">
            <QrCode className="h-7 w-7" />
          </div>
          <h2 className="font-display text-3xl font-semibold text-[#171412]">
            Código QR no disponible
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">{errorInit}</p>
          <p className="mt-4 rounded-xl bg-[#FAF7F2] p-3.5 text-xs text-stone-500 ring-1 ring-[#E8E1D7]">
            Escanea nuevamente el código QR físico ubicado sobre tu mesa o consulta con nuestro
            personal de salón.
          </p>
        </div>
      </div>
    );
  }

  if (sesionCerradaMsg) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#171412] p-6 text-center">
        <div className="max-w-md rounded-3xl border border-[#E8E1D7] bg-[#FAF7F2] p-8 text-[#171412] shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECF6F2] text-[#1E6B52]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="font-display mt-4 text-3xl font-semibold">¡Gracias por visitarnos!</h2>
          <p className="mt-2 text-sm text-stone-600">{sesionCerradaMsg}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 w-full rounded-full bg-[#7C1D24] py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-[#5C141A]"
          >
            Escanear nuevamente esta mesa
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-36 text-[#171412]">
      {/* Toast elegante */}
      {toast && (
        <div className="animate-fade-up fixed top-4 right-4 left-4 z-50 mx-auto max-w-md">
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl ring-1 ${
              toast.tone === 'success'
                ? 'bg-[#1E6B52] text-white ring-emerald-400/30'
                : toast.tone === 'warn'
                ? 'bg-[#9A6518] text-white ring-amber-300/30'
                : 'bg-[#171412] text-[#F6ECDA] ring-[#B8863B]/40'
            }`}
          >
            <span>{toast.msg}</span>
            <button onClick={() => setToast(null)} className="opacity-80 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Cabecera Exclusiva de Mesa QR */}
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-[#171412]/96 text-[#FAF7F2] shadow-sm backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <BrandEmblem size={38} variant="dark" />
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-semibold leading-none tracking-tight sm:text-2xl">
                  El Buen Sabor
                </h1>
                <p className="mt-1 truncate text-[11px] font-medium text-[#D5AB67]">
                  Piso {mesa?.piso_numero} · Mesa{' '}
                  <span className="font-extrabold tracking-wide text-[#FAF7F2]">
                    {mesa?.mesa_codigo}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setMozoModalOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-stone-700 bg-[#241F1C] px-3.5 py-2 text-xs font-semibold text-stone-200 transition hover:border-[#B8863B] hover:text-[#D5AB67]"
              >
                <BellRing className="h-3.5 w-3.5 text-[#D5AB67]" />
                <span className="sm:hidden">Mozo</span>
                <span className="hidden sm:inline">Llamar Mozo</span>
              </button>
            </div>
          </div>

          {/* Pestañas segmentadas */}
          <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-full bg-[#241F1C] p-1 ring-1 ring-white/10">
            <button
              onClick={() => setTab('carta')}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-bold transition ${
                tab === 'carta'
                  ? 'bg-[#FAF7F2] text-[#171412] shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              La Carta
            </button>
            <button
              onClick={() => {
                setTab('pedidos');
                cargarMisPedidos();
              }}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-bold transition ${
                tab === 'pedidos'
                  ? 'bg-[#FAF7F2] text-[#171412] shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Mis Pedidos
              {pedidosActivosCount > 0 && (
                <span className="rounded-full bg-[#7C1D24] px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {pedidosActivosCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {tab === 'carta' ? (
          <div className="space-y-6">
            {/* Buscador + Categorías + Etiquetas */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 left-4 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar Lomo Saltado, Bife Ancho, Chicha..."
                  className="w-full rounded-full border border-[#E8E1D7] bg-white py-2.5 pr-10 pl-11 text-sm shadow-2xs focus:border-[#7C1D24] focus:outline-none"
                />
                {busqueda && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setBusqueda('')}
                    className="absolute top-2.5 right-3 rounded-full p-1 text-stone-400 hover:bg-[#F3EDE3] hover:text-stone-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
                <button
                  onClick={() => setCatActiva('TODAS')}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    catActiva === 'TODAS'
                      ? 'bg-[#7C1D24] text-white shadow-xs'
                      : 'border border-[#E8E1D7] bg-white text-stone-700 hover:border-[#B8863B]'
                  }`}
                >
                  Toda la Carta
                </button>
                {categorias.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCatActiva(String(c.id))}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                      catActiva === String(c.id)
                        ? 'bg-[#7C1D24] text-white shadow-xs'
                        : 'border border-[#E8E1D7] bg-white text-stone-700 hover:border-[#B8863B]'
                    }`}
                  >
                    {c.nombre}
                  </button>
                ))}
              </div>

              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                {etiquetas.map((et) => (
                  <button
                    key={et.id}
                    onClick={() => setTagActivo(tagActivo === et.nombre ? '' : et.nombre)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      tagActivo === et.nombre
                        ? 'bg-[#171412] text-[#D5AB67]'
                        : 'bg-[#F3EDE3] text-stone-600 hover:bg-[#E8E1D7]'
                    }`}
                  >
                    #{et.nombre.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid Editorial de Platos */}
            {cargandoCarta ? (
              <MenuGridSkeleton count={6} />
            ) : platosFiltrados.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DFD7CB] bg-white p-10 text-center">
                <UtensilsCrossed className="mx-auto h-9 w-9 text-stone-300" />
                <p className="font-display mt-3 text-xl font-semibold text-[#171412]">
                  No encontramos platos con ese filtro
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Prueba limpiando los filtros o pregúntale directamente a SaborBot.
                </p>
                {hayFiltrosActivos && (
                  <button
                    type="button"
                    onClick={() => {
                      setCatActiva('TODAS');
                      setTagActivo('');
                      setBusqueda('');
                    }}
                    className="mt-4 rounded-full bg-[#171412] px-5 py-2 text-xs font-bold text-[#D5AB67] transition hover:bg-[#241F1C]"
                  >
                    Mostrar toda la carta
                  </button>
                )}
              </div>
            ) : (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {platosFiltrados.map((plato) => {
                const infoCarrito = cartInfoByPlatoId.get(plato.id);
                const qtyEnCarrito = infoCarrito?.totalQty || 0;
                const ultimoItem = infoCarrito?.items?.[infoCarrito.items.length - 1] || null;
                return (
                <article
                  key={plato.id}
                  onClick={() => setPlatoDetalle(plato)}
                  className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white shadow-2xs transition duration-300 hover:-translate-y-0.5 hover:border-[#D5AB67] hover:shadow-md active:scale-[0.99] ${
                    qtyEnCarrito > 0
                      ? 'border-[#D5AB67] ring-1 ring-[#7C1D24]/20'
                      : 'border-[#E8E1D7]'
                  } ${!plato.disponible ? 'opacity-65' : ''}`}
                >
                  <div className="relative h-44 w-full overflow-hidden sm:h-48">
                    <DishImage
                      src={plato.imagen_url}
                      alt={plato.nombre}
                      fallbackText={plato.nombre}
                      className="h-full w-full transition duration-500 group-hover:scale-105"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-[#171412]/80 px-3 py-1 text-[10px] font-bold tracking-wide text-[#F6ECDA] backdrop-blur-xs">
                      {plato.categoria_nombre}
                    </span>
                    {plato.destacado && plato.disponible && (
                      <span className="absolute top-3 right-3 rounded-full bg-[#B8863B] px-2.5 py-0.5 text-[10px] font-extrabold text-[#171412]">
                        De la Casa
                      </span>
                    )}
                    {qtyEnCarrito > 0 && plato.disponible && (
                      <span className="absolute right-3 bottom-3 rounded-full bg-[#7C1D24] px-2.5 py-1 text-[10px] font-extrabold text-[#FAF7F2] shadow-md ring-1 ring-[#D5AB67]/70">
                        {qtyEnCarrito} en tu pedido
                      </span>
                    )}
                    {!plato.disponible && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#171412]/65">
                        <span className="rounded-full bg-[#7C1D24] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                          Agotado hoy
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-xl font-semibold leading-tight text-[#171412] group-hover:text-[#7C1D24]">
                        {plato.nombre}
                      </h3>
                      <span className="tabular-nums shrink-0 text-base font-extrabold text-[#7C1D24]">
                        {formatSoles(plato.precio)}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-stone-500">
                      {plato.descripcion}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-[#F3EDE3] pt-3">
                      <div className="flex items-center gap-2.5 text-[11px] font-medium text-stone-500">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#B8863B]" />
                          {plato.tiempo_prep_min} min
                        </span>
                        {plato.porciones > 1 && (
                          <span className="flex items-center gap-1 font-bold text-[#9A6E2D]">
                            <Users className="h-3.5 w-3.5" />
                            Para {plato.porciones}
                          </span>
                        )}
                      </div>

                      {qtyEnCarrito > 0 && plato.disponible ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 rounded-full bg-[#171412] p-0.5 text-[#FAF7F2] shadow-xs ring-1 ring-[#B8863B]/50"
                        >
                          <button
                            type="button"
                            aria-label={`Quitar uno de ${plato.nombre}`}
                            onClick={() => ultimoItem && updateCartQty(ultimoItem.key, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[#FAF7F2] transition hover:bg-[#7C1D24]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-nums min-w-[22px] text-center text-xs font-extrabold text-[#D5AB67]">
                            {qtyEnCarrito}
                          </span>
                          <button
                            type="button"
                            aria-label={`Agregar uno más de ${plato.nombre}`}
                            onClick={() => {
                              if (plato.permite_termino) {
                                setPlatoDetalle(plato);
                              } else {
                                addToCart(plato);
                              }
                            }}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#7C1D24] text-white transition hover:bg-[#9B262F]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!plato.disponible}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (plato.permite_termino) {
                              setPlatoDetalle(plato);
                            } else {
                              addToCart(plato);
                              showToast(`Agregado: ${plato.nombre}`, 'success');
                            }
                          }}
                          className="flex items-center gap-1 rounded-full bg-[#7C1D24] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#5C141A] disabled:bg-stone-300"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {plato.permite_termino ? 'Elegir' : 'Agregar'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
            )}
          </div>
        ) : (
          /* MIS PEDIDOS */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#171412]">
                  Seguimiento de tus Pedidos
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Estado actualizado de tus órdenes para la mesa{' '}
                  <strong>{mesa?.mesa_codigo}</strong> (Piso {mesa?.piso_numero}).
                </p>
              </div>
              <button
                onClick={() => setTab('carta')}
                className="rounded-full bg-[#7C1D24] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#5C141A]"
              >
                + Pedir algo más
              </button>
            </div>

            {misPedidos.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DFD7CB] bg-white p-12 text-center">
                <ClipboardList className="mx-auto h-10 w-10 text-stone-300" />
                <p className="font-display mt-3 text-xl font-semibold text-[#171412]">
                  Aún no realizas ningún pedido
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Explora la carta o pídele recomendaciones personalizadas a SaborBot.
                </p>
                <button
                  onClick={() => setTab('carta')}
                  className="mt-5 rounded-full bg-[#171412] px-6 py-2.5 text-xs font-bold text-[#D5AB67]"
                >
                  Explorar la Carta
                </button>
              </div>
            ) : (
              misPedidos.map((pedido) => (
                <section
                  key={pedido.id}
                  className="space-y-4 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EDE3] pb-3.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#171412]">
                          {pedido.codigo}
                        </span>
                        <span className="text-xs text-stone-400 tabular-nums">
                          · {formatHora(pedido.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        Pago: <strong>{METODO_PAGO_LABEL[pedido.metodo_pago] || pedido.metodo_pago}</strong>
                        {pedido.codigo_operacion && ` (Op: ${pedido.codigo_operacion})`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="tabular-nums text-lg font-extrabold text-[#7C1D24]">
                        {formatSoles(pedido.total)}
                      </span>
                      {pedido.comprobante_id && (
                        <button
                          onClick={() => setComprobanteActivoId(pedido.comprobante_id)}
                          className="flex items-center gap-1.5 rounded-full bg-[#171412] px-3.5 py-1.5 text-xs font-bold text-[#D5AB67] transition hover:bg-[#241F1C]"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {pedido.comprobante_numero}
                        </button>
                      )}
                    </div>
                  </div>

                  <OrderStatusStepper pedido={pedido} />

                  {['PAGADO', 'EN_PREPARACION'].includes(pedido.estado) && (() => {
                    const est = calcularEstimadoPedido(pedido);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6CFA3] bg-[#FBF4E6]/80 px-3.5 py-2 text-xs text-[#7D5214]">
                        <span className="flex items-center gap-1.5 font-bold">
                          {pedido.estado === 'EN_PREPARACION' ? (
                            <Flame className="h-3.5 w-3.5 text-[#7C1D24]" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 text-[#B8863B]" />
                          )}
                          {pedido.estado === 'EN_PREPARACION'
                            ? 'En fuego en cocina'
                            : 'En cola prioritaria de cocina'}
                        </span>
                        <span className="tabular-nums font-extrabold text-[#171412]">
                          {est.restantes <= 3
                            ? 'Saliendo en breve (~2–3 min)'
                            : `Tiempo estimado: ~${est.restantes} min`}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="rounded-xl bg-[#FAF7F2] p-3.5 ring-1 ring-[#F0EAE0]">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-stone-400">
                      Detalle de tu orden
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {(pedido.items || []).map((it) => (
                        <li key={it.id} className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#171412]">{it.cantidad}x </span>
                            <span className="font-semibold text-stone-800">{it.plato_nombre}</span>
                            {(it.termino_coccion || it.guarnicion || it.notas_plato) && (
                              <p className="pl-5 text-[11px] text-stone-500">
                                {[
                                  it.termino_coccion && TERMINO_LABEL[it.termino_coccion],
                                  it.guarnicion,
                                  it.notas_plato,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                          <span className="tabular-nums font-semibold text-stone-700">
                            {formatSoles(it.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              ))
            )}
          </div>
        )}
      </main>

      {/* Barra flotante de Carrito */}
      {cartCount > 0 && (
        <div className="animate-fade-up fixed right-4 bottom-4 left-4 z-40 mx-auto max-w-xl">
          <button
            onClick={() => setCheckoutOpen(true)}
            className={`flex w-full items-center justify-between rounded-2xl bg-[#171412] px-5 py-4 text-[#FAF7F2] shadow-2xl transition hover:bg-[#241F1C] ${
              agotadosEnCarrito.length > 0
                ? 'ring-2 ring-amber-400/90'
                : 'ring-1 ring-[#B8863B]/60'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl bg-[#B8863B] text-sm font-extrabold text-[#171412] ${
                  cartPopping ? 'animate-cart-pop' : ''
                }`}
              >
                {cartCount}
              </span>
              <div className="text-left">
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  Revisar Pedido y Pagar
                  {agotadosEnCarrito.length > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-[#171412]">
                      <AlertTriangle className="h-3 w-3" />
                      {agotadosEnCarrito.length} agotado
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-stone-400">
                  Boleta o Factura · IGV 18% incluido
                </p>
              </div>
            </div>
            <div className="tabular-nums flex items-center gap-2 text-lg font-extrabold text-[#D5AB67]">
              <span>{formatSoles(cartTotal)}</span>
              <ShoppingBag className="h-5 w-5" />
            </div>
          </button>
        </div>
      )}

      {/* Mascota Robot Flotante Animada (SaborBot) */}
      <SaborBotFab
        onClick={() => setChatOpen(true)}
        hidden={chatOpen || checkoutOpen || Boolean(platoDetalle) || mozoModalOpen}
        liftForCart={cartCount > 0}
      />

      {/* Modales y Drawers */}
      <DishDetailModal
        plato={platoDetalle}
        onClose={() => setPlatoDetalle(null)}
        onAdd={(plato, opts) => {
          addToCart(plato, opts);
          showToast(`Agregado: ${plato.nombre}`, 'success');
        }}
      />

      <ChatbotDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        cartCount={cartCount}
        onOpenCheckout={() => setCheckoutOpen(true)}
        onAddDish={(plato, opts) => {
          addToCart(plato, opts);
          showToast(`Agregado desde SaborBot: ${plato.nombre}`, 'success');
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cart={cart}
        cartTotal={cartTotal}
        updateCartQty={updateCartQty}
        removeFromCart={removeFromCart}
        clearCart={clearCart}
        restaurante={restaurante}
        mesa={mesa}
        platos={platos}
        onOrderCreated={(nuevoPedido) => {
          setMisPedidos((prev) => [nuevoPedido, ...prev.filter((p) => p.id !== nuevoPedido.id)]);
          setTab('pedidos');
          showToast(
            nuevoPedido.estado === 'PAGADO'
              ? `Pago aprobado · Tu pedido ${nuevoPedido.codigo} ya está en Cocina.`
              : `Pedido ${nuevoPedido.codigo} registrado. Sigue su estado aquí.`,
            'success'
          );
          if (nuevoPedido.comprobante_id) {
            setComprobanteActivoId(nuevoPedido.comprobante_id);
          }
        }}
      />

      {comprobanteActivoId && (
        <TicketComprobanteModal
          comprobanteId={comprobanteActivoId}
          mode="cliente"
          onClose={() => setComprobanteActivoId(null)}
        />
      )}

      {/* Modal Llamar al Mozo */}
      {mozoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-[#E8E1D7] bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#171412]">
                Asistencia en Mesa
              </h3>
              <button onClick={() => setMozoModalOpen(false)} className="text-stone-400 hover:text-stone-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-stone-500">
              Avisaremos al mozo del <strong>Piso {mesa?.piso_numero}</strong> para atender tu mesa{' '}
              <strong>{mesa?.mesa_codigo}</strong>:
            </p>
            <div className="space-y-2">
              {MOTIVOS_MOZO.map((motivo) => (
                <button
                  key={motivo}
                  disabled={mozoLoading}
                  onClick={() => handleLlamarMozo(motivo)}
                  className="w-full rounded-xl border border-[#E8E1D7] bg-[#FAF7F2] px-4 py-3 text-left text-xs font-bold text-[#171412] transition hover:border-[#B8863B] hover:bg-[#F6ECDA]/50"
                >
                  {motivo}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
