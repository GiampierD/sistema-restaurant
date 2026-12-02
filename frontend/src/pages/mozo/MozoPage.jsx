import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BellRing,
  CheckCircle2,
  Banknote,
  Users,
  PlusCircle,
  DoorOpen,
  RefreshCw,
  X,
  UtensilsCrossed,
  Clock,
  Calendar,
  UserCheck,
  XCircle,
} from 'lucide-react';
import StaffLayout from '../../layouts/StaffLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { staffApi, publicApi, extractErrorMessage } from '../../api/client.js';
import { formatSoles, formatHora, METODO_PAGO_LABEL } from '../../utils/format.js';
import TicketComprobanteModal from '../../components/TicketComprobanteModal.jsx';
import FormError from '../../components/FormError.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import { crearCobroMesaSchema, crearPedidoAsistidoSchema } from '../../validations/schemas.js';

const BADGE_RESERVA = {
  PENDIENTE: 'bg-amber-100 text-amber-800',
  CONFIRMADA: 'bg-emerald-100 text-emerald-800',
  CHECKIN: 'bg-sky-100 text-sky-800',
  COMPLETADA: 'bg-stone-200 text-stone-700',
  CANCELADA: 'bg-red-100 text-red-700',
  NO_SHOW: 'bg-stone-200 text-stone-600',
};

export default function MozoPage() {
  const { usuario, token } = useAuth();
  const { socket, connected } = useSocket(token);

  const pisoInicial = usuario?.pisos?.[0]?.numero || 'TODOS';
  const [vista, setVista] = useState('salon'); // 'salon' | 'reservas'
  const [pisoFiltro, setPisoFiltro] = useState(pisoInicial);
  const [mesas, setMesas] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [alertas, setAlertas] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [carta, setCarta] = useState([]);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(null);

  // Modales
  const [cobroModalPedido, setCobroModalPedido] = useState(null);
  const [pedidoAsistidoMesa, setPedidoAsistidoMesa] = useState(null);
  const [comprobanteId, setComprobanteId] = useState(null);
  const [confirmLiberarMesa, setConfirmLiberarMesa] = useState(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 5000);
  }, []);

  const cargarDatos = useCallback(async () => {
    const q = pisoFiltro === 'TODOS' ? '' : `?pisoNumero=${pisoFiltro}`;
    const [mRes, pRes, aRes, rRes] = await Promise.all([
      staffApi.get(`/pisos/mesas${q}`),
      staffApi.get(`/pedidos/mozo${q}`),
      staffApi.get(`/alertas${q}`),
      staffApi.get(`/reservas${q}`),
    ]);
    setMesas(mRes.data.mesas || []);
    setPedidos(pRes.data.pedidos || []);
    setAlertas(aRes.data.alertas || []);
    setReservas(rRes.data.reservas || []);
  }, [pisoFiltro]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useEffect(() => {
    publicApi.get('/carta?soloDisponibles=true').then(({ data }) => setCarta(data.platos || []));
  }, []);

  useEffect(() => {
    if (!socket) return;
    if (pisoFiltro !== 'TODOS') {
      socket.emit('piso:suscribir', pisoFiltro);
    } else {
      [1, 2, 3].forEach((n) => socket.emit('piso:suscribir', n));
    }

    const onPedidoListo = (ped) => {
      showToast(`🍽️ ¡Pedido LISTO en Cocina! Piso ${ped.piso_numero} · ${ped.mesa_codigo}`);
      cargarDatos();
    };
    const onCobroMesa = ({ pedido }) => {
      showToast(
        `💵 Cobro en mesa solicitado: ${pedido.mesa_codigo} (${formatSoles(pedido.total)})`
      );
      cargarDatos();
    };
    const onLlamarMozo = (alerta) => {
      showToast(`🔔 ${alerta.mesa_codigo} llama al mozo: "${alerta.mensaje}"`);
      cargarDatos();
    };
    const onReservaNueva = (res) => {
      showToast(
        `📅 Nueva reserva en Piso ${res.piso_numero} (${res.mesa_codigo}): ${res.nombre_cliente} · ${res.hora_reserva}`
      );
      cargarDatos();
    };
    const onRefresh = () => cargarDatos();

    socket.on('pedido:listo', onPedidoListo);
    socket.on('pedido:pendiente_cobro_mesa', onCobroMesa);
    socket.on('alerta:llamar_mozo', onLlamarMozo);
    socket.on('alerta:atendida', onRefresh);
    socket.on('pedido:estado_actualizado', onRefresh);
    socket.on('mesa:actualizada', onRefresh);
    socket.on('reserva:nueva', onReservaNueva);
    socket.on('reserva:actualizada', onRefresh);

    return () => {
      socket.off('pedido:listo', onPedidoListo);
      socket.off('pedido:pendiente_cobro_mesa', onCobroMesa);
      socket.off('alerta:llamar_mozo', onLlamarMozo);
      socket.off('alerta:atendida', onRefresh);
      socket.off('pedido:estado_actualizado', onRefresh);
      socket.off('mesa:actualizada', onRefresh);
      socket.off('reserva:nueva', onReservaNueva);
      socket.off('reserva:actualizada', onRefresh);
    };
  }, [socket, pisoFiltro, cargarDatos, showToast]);

  const atenderAlerta = async (id) => {
    setBusy(`al-${id}`);
    try {
      await staffApi.patch(`/alertas/${id}/atender`);
      cargarDatos();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const entregarPedido = async (pedido) => {
    setBusy(`ent-${pedido.id}`);
    try {
      await staffApi.patch(`/pedidos/${pedido.id}/entregar`);
      showToast(`✅ Entregado en ${pedido.mesa_codigo} (${pedido.codigo}).`);
      cargarDatos();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const liberarMesa = (mesa) => {
    setConfirmLiberarMesa(mesa);
  };

  const confirmarLiberarMesa = async () => {
    if (!confirmLiberarMesa) return;
    const mesa = confirmLiberarMesa;
    setBusy(`lib-${mesa.id}`);
    try {
      const { data } = await staffApi.post(`/pisos/mesas/${mesa.id}/liberar`);
      showToast(data.mensaje);
      setConfirmLiberarMesa(null);
      cargarDatos();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const cambiarEstadoReserva = async (reserva, nuevoEstado) => {
    setBusy(`res-${reserva.id}`);
    try {
      const { data } = await staffApi.patch(`/reservas/${reserva.id}/estado`, {
        estado: nuevoEstado,
      });
      showToast(data.mensaje);
      cargarDatos();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const pedidosListos = pedidos.filter((p) => p.estado === 'LISTO');
  const pedidosPorCobrar = pedidos.filter((p) => p.estado === 'PENDIENTE_PAGO');
  const reservasActivas = reservas.filter((r) =>
    ['PENDIENTE', 'CONFIRMADA', 'CHECKIN'].includes(r.estado)
  );

  return (
    <StaffLayout
      title="Salón y Atención — 3 Pisos"
      subtitle="Entregas desde cocina, cobro en mesa, llamados, mapa de mesas y reservas del piso"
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

      {/* Barra de controles: Vista + Pisos (scroll táctil limpio en móvil) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
          <div className="flex shrink-0 rounded-full border border-[#E8E1D7] bg-white p-1 shadow-2xs">
            <button
              onClick={() => setVista('salon')}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition ${
                vista === 'salon'
                  ? 'bg-[#171412] text-[#D5AB67] shadow-xs'
                  : 'text-stone-600 hover:text-[#171412]'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Salón y Mesas
            </button>
            <button
              onClick={() => setVista('reservas')}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition ${
                vista === 'reservas'
                  ? 'bg-[#171412] text-[#D5AB67] shadow-xs'
                  : 'text-stone-600 hover:text-[#171412]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Reservas ({reservasActivas.length})
            </button>
          </div>

          <div className="flex shrink-0 gap-1 rounded-full border border-[#E8E1D7] bg-white p-1 shadow-2xs">
            {[
              { val: 'TODOS', label: 'Todos' },
              { val: 1, label: 'Piso 1' },
              { val: 2, label: 'Piso 2' },
              { val: 3, label: 'Piso 3' },
            ].map((p) => (
              <button
                key={String(p.val)}
                onClick={() => setPisoFiltro(p.val)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  pisoFiltro === p.val
                    ? 'bg-[#7C1D24] text-white'
                    : 'text-stone-600 hover:bg-[#FAF7F2]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={cargarDatos}
          className="flex items-center gap-1.5 rounded-full border border-[#E8E1D7] bg-white px-4 py-2 text-xs font-bold text-stone-700 transition hover:border-[#B8863B]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualizar
        </button>
      </div>

      {vista === 'salon' ? (
        <>
          {/* Fila superior: Listos + Cobros + Alertas */}
          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            {/* 1. LISTOS PARA ENTREGAR */}
            <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center justify-between border-b border-stone-100 pb-2.5">
                <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                  <UtensilsCrossed className="h-4 w-4 text-emerald-600" />
                  Listos en Cocina
                </h2>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                  {pedidosListos.length}
                </span>
              </div>
              {pedidosListos.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">
                  Sin pedidos listos pendientes
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pedidosListos.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-[#141210] px-2 py-0.5 text-xs font-extrabold text-amber-400">
                          Piso {p.piso_numero} · {p.mesa_codigo}
                        </span>
                        <span className="text-[11px] font-semibold text-stone-500">
                          {formatHora(p.listo_en)}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-0.5 text-xs text-stone-700">
                        {(p.items || []).map((it) => (
                          <li key={it.id}>
                            <strong>{it.cantidad}x</strong> {it.plato_nombre}
                          </li>
                        ))}
                      </ul>
                      <button
                        disabled={busy === `ent-${p.id}`}
                        onClick={() => entregarPedido(p)}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Confirmar Entrega
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. COBROS EN MESA */}
            <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center justify-between border-b border-stone-100 pb-2.5">
                <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                  <Banknote className="h-4 w-4 text-amber-600" />
                  Por Cobrar en Mesa
                </h2>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                  {pedidosPorCobrar.length}
                </span>
              </div>
              {pedidosPorCobrar.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">
                  Sin cobros pendientes en mesa
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pedidosPorCobrar.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-amber-200 bg-amber-50/60 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-stone-900">
                          Piso {p.piso_numero} · {p.mesa_codigo}
                        </span>
                        <span className="text-sm font-extrabold text-red-900">
                          {formatSoles(p.total)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-stone-600">
                        {p.codigo} · {METODO_PAGO_LABEL[p.metodo_pago]} ·{' '}
                        {p.tipo_comprobante_solicitado}
                      </p>
                      <button
                        onClick={() => setCobroModalPedido(p)}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#B8863B] py-2 text-xs font-extrabold text-[#171412] transition hover:bg-[#D5AB67]"
                      >
                        <Banknote className="h-4 w-4" />
                        Cobrar y Enviar a Cocina
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. LLAMADOS AL MOZO */}
            <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center justify-between border-b border-stone-100 pb-2.5">
                <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-red-800">
                  <BellRing className="h-4 w-4 text-red-700" />
                  Llamados de Mesas
                </h2>
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-extrabold text-red-800">
                  {alertas.length}
                </span>
              </div>
              {alertas.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">Sin alertas pendientes</p>
              ) : (
                <div className="space-y-2">
                  {alertas.map((al) => (
                    <div
                      key={al.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-red-100 bg-red-50/60 p-3"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-stone-900">
                          Piso {al.piso_numero} · {al.mesa_codigo}
                        </p>
                        <p className="text-xs text-stone-600">{al.mensaje}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[10px] text-stone-400">
                          <Clock className="h-3 w-3" /> {formatHora(al.created_at)}
                        </p>
                      </div>
                      <button
                        disabled={busy === `al-${al.id}`}
                        onClick={() => atenderAlerta(al.id)}
                        className="shrink-0 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800"
                      >
                        Atender
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Mapa Visual de Mesas */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-stone-900">
                Mapa de Mesas {pisoFiltro === 'TODOS' ? '(3 Pisos)' : `(Piso ${pisoFiltro})`}
              </h2>
              <span className="text-xs text-stone-500">
                {mesas.filter((m) => m.estado === 'OCUPADA').length} ocupadas ·{' '}
                {mesas.filter((m) => m.estado === 'DISPONIBLE').length} disponibles
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mesas.map((m) => {
                const ocupada = m.estado === 'OCUPADA';
                const tieneListo = m.pedidos_listos > 0;
                const tienePorCobrar = m.pedidos_pendiente_pago > 0;

                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl border bg-white p-4 shadow-2xs transition ${
                      tieneListo
                        ? 'border-emerald-500 ring-2 ring-emerald-200'
                        : tienePorCobrar
                        ? 'border-amber-400 ring-1 ring-amber-200'
                        : ocupada
                        ? 'border-red-300'
                        : 'border-stone-200/90'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[11px] font-semibold text-stone-400">
                          Piso {m.piso_numero} · {m.piso_nombre}
                        </span>
                        <h3 className="text-xl font-extrabold text-stone-900">{m.codigo}</h3>
                        <p className="flex items-center gap-1 text-xs text-stone-500">
                          <Users className="h-3.5 w-3.5" /> {m.capacidad} personas
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                          ocupada
                            ? 'bg-red-100 text-red-800'
                            : m.estado === 'MANTENIMIENTO'
                            ? 'bg-stone-200 text-stone-600'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {m.estado}
                      </span>
                    </div>

                    {ocupada && (
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                        {m.pedidos_listos > 0 && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-white">
                            {m.pedidos_listos} listo(s)
                          </span>
                        )}
                        {m.pedidos_en_cocina > 0 && (
                          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-800">
                            {m.pedidos_en_cocina} en cocina
                          </span>
                        )}
                        {m.pedidos_pendiente_pago > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">
                            {m.pedidos_pendiente_pago} por cobrar
                          </span>
                        )}
                        {m.pedidos_por_validar > 0 && (
                          <span className="rounded-full bg-purple-100 px-2 py-0.5 text-purple-800">
                            {m.pedidos_por_validar} Yape/Plin
                          </span>
                        )}
                        {m.pedidos_entregados > 0 && (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-700">
                            {m.pedidos_entregados} entregado(s)
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-4 flex gap-2">
                      <button
                        onClick={() => setPedidoAsistidoMesa(m)}
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#141210] py-2 text-xs font-bold text-white transition hover:bg-stone-800"
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-amber-400" />
                        Pedido Asistido
                      </button>
                      {ocupada && (
                        <button
                          disabled={busy === `lib-${m.id}`}
                          onClick={() => liberarMesa(m)}
                          className="flex items-center justify-center gap-1 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-bold text-stone-700 transition hover:border-red-400 hover:bg-red-50 hover:text-red-800"
                          title="Liberar mesa cuando los comensales se retiren"
                        >
                          <DoorOpen className="h-3.5 w-3.5" />
                          Liberar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* PESTAÑA: RESERVAS DEL PISO */
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-stone-900">
                Reservas Próximas {pisoFiltro === 'TODOS' ? '(3 Pisos)' : `(Piso ${pisoFiltro})`}
              </h2>
              <p className="text-xs text-stone-500">
                Al marcar <strong>Check-in</strong>, la mesa asignada se abre automáticamente para
                que el cliente escanee su código QR.
              </p>
            </div>
          </div>

          {reservas.length === 0 ? (
            <p className="py-12 text-center text-xs text-stone-400">
              No hay reservas registradas para esta selección.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 uppercase">
                    <th className="py-2.5 pr-3">Código</th>
                    <th className="py-2.5 pr-3">Fecha / Hora</th>
                    <th className="py-2.5 pr-3">Piso / Mesa</th>
                    <th className="py-2.5 pr-3">Cliente</th>
                    <th className="py-2.5 pr-3">Pers.</th>
                    <th className="py-2.5 pr-3">Estado</th>
                    <th className="py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {reservas.map((r) => (
                    <tr key={r.id} className="hover:bg-stone-50/70">
                      <td className="py-3 pr-3 font-mono font-extrabold text-stone-900">
                        {r.codigo}
                      </td>
                      <td className="py-3 pr-3 font-semibold text-stone-700">
                        {r.fecha_reserva} · {r.hora_reserva}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded bg-stone-900 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                          P{r.piso_numero} · {r.mesa_codigo || 'Sin mesa'}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-stone-900">{r.nombre_cliente}</p>
                        <p className="text-[11px] text-stone-500">
                          {r.telefono} {r.notas ? `· ${r.notas}` : ''}
                        </p>
                      </td>
                      <td className="py-3 pr-3 font-bold">{r.cantidad_personas}</td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            BADGE_RESERVA[r.estado] || 'bg-stone-100'
                          }`}
                        >
                          {r.estado}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {['PENDIENTE', 'CONFIRMADA'].includes(r.estado) && (
                            <>
                              <button
                                disabled={busy === `res-${r.id}`}
                                onClick={() => cambiarEstadoReserva(r, 'CHECKIN')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                <UserCheck className="h-3.5 w-3.5" /> Check-in
                              </button>
                              <button
                                disabled={busy === `res-${r.id}`}
                                onClick={() => cambiarEstadoReserva(r, 'NO_SHOW')}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2 py-1.5 text-[11px] font-bold text-stone-600 hover:bg-red-50 hover:text-red-700"
                                title="Marcar No asistió"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {r.estado === 'CHECKIN' && (
                            <button
                              disabled={busy === `res-${r.id}`}
                              onClick={() => cambiarEstadoReserva(r, 'COMPLETADA')}
                              className="rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-bold text-amber-400"
                            >
                              Completar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Cobro en Mesa (React Hook Form + Zod) */}
      {cobroModalPedido && (
        <CobroMesaModal
          pedido={cobroModalPedido}
          onClose={() => setCobroModalPedido(null)}
          onConfirmed={(data) => {
            showToast(data.mensaje);
            setCobroModalPedido(null);
            if (data.pedido?.comprobante_id) setComprobanteId(data.pedido.comprobante_id);
            cargarDatos();
          }}
        />
      )}

      {/* Modal Pedido Asistido */}
      {pedidoAsistidoMesa && (
        <PedidoAsistidoModal
          mesa={pedidoAsistidoMesa}
          carta={carta}
          onClose={() => setPedidoAsistidoMesa(null)}
          onCreated={(ped) => {
            showToast(`Pedido asistido ${ped.codigo} creado para ${pedidoAsistidoMesa.codigo}.`);
            setPedidoAsistidoMesa(null);
            if (ped.comprobante_id) setComprobanteId(ped.comprobante_id);
            cargarDatos();
          }}
        />
      )}

      {comprobanteId && (
        <TicketComprobanteModal
          comprobanteId={comprobanteId}
          mode="staff"
          onClose={() => setComprobanteId(null)}
        />
      )}

      <ConfirmModal
        open={Boolean(confirmLiberarMesa)}
        title={`¿Liberar la mesa ${confirmLiberarMesa?.codigo}?`}
        description="Se cerrará la sesión QR actual de los comensales y la mesa quedará disponible para los siguientes clientes."
        confirmText="Sí, liberar mesa"
        tone="warning"
        loading={busy === `lib-${confirmLiberarMesa?.id}`}
        onConfirm={confirmarLiberarMesa}
        onCancel={() => setConfirmLiberarMesa(null)}
      />
    </StaffLayout>
  );
}

function CobroMesaModal({ pedido, onClose, onConfirmed }) {
  const [serverError, setServerError] = useState(null);
  const schema = useMemo(() => crearCobroMesaSchema(Number(pedido.total)), [pedido.total]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      metodoCobro: pedido.metodo_pago === 'POS_MOZO' ? 'POS_MOZO' : 'EFECTIVO',
      montoRecibido: Number(pedido.total),
    },
  });

  const metodoCobro = watch('metodoCobro');
  const montoRecibido = Number(watch('montoRecibido') || 0);

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      const { data } = await staffApi.post(`/pagos/confirmar/${pedido.id}`, {
        metodo_pago: values.metodoCobro,
        monto_recibido:
          values.metodoCobro === 'EFECTIVO' ? Number(values.montoRecibido) : Number(pedido.total),
      });
      onConfirmed(data);
    } catch (err) {
      setServerError(extractErrorMessage(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="w-full max-w-md space-y-4 rounded-3xl border border-[#E8E1D7] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl font-semibold text-[#171412]">
            Cobrar {pedido.mesa_codigo} ({pedido.codigo})
          </h3>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5 text-stone-400" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#171412] p-4 text-center text-[#FAF7F2]">
          <p className="text-xs text-stone-400">Total a cobrar (IGV incluido)</p>
          <p className="tabular-nums text-3xl font-extrabold text-[#D5AB67]">
            {formatSoles(pedido.total)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {['EFECTIVO', 'POS_MOZO'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setValue('metodoCobro', m, { shouldValidate: true })}
              className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                metodoCobro === m
                  ? 'border-[#7C1D24] bg-[#FBF2F2] text-[#7C1D24]'
                  : 'border-[#E8E1D7] text-stone-600'
              }`}
            >
              {METODO_PAGO_LABEL[m]}
            </button>
          ))}
        </div>

        {metodoCobro === 'EFECTIVO' && (
          <div>
            <label className="mb-1 block text-xs font-bold text-stone-700">
              Monto recibido en efectivo (S/)
            </label>
            <input
              type="number"
              step="0.10"
              {...register('montoRecibido')}
              className={`tabular-nums w-full rounded-xl border px-3 py-2.5 text-sm font-bold ${
                errors.montoRecibido ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={errors.montoRecibido} />
            {montoRecibido >= Number(pedido.total) && (
              <p className="tabular-nums mt-1.5 text-xs font-bold text-[#1E6B52]">
                Vuelto a entregar: {formatSoles(montoRecibido - Number(pedido.total))}
              </p>
            )}
          </div>
        )}

        {serverError && <p className="text-xs font-bold text-[#7C1D24]">{serverError}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-full bg-[#1E6B52] py-3.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#16533F] disabled:bg-stone-300"
        >
          {isSubmitting ? 'Procesando...' : 'Confirmar Pago, Emitir Comprobante y Enviar a Cocina'}
        </button>
      </form>
    </div>
  );
}

function PedidoAsistidoModal({ mesa, carta, onClose, onCreated }) {
  const [items, setItems] = useState([]);
  const [busq, setBusq] = useState('');
  const [serverError, setServerError] = useState(null);

  const total = Number(items.reduce((s, i) => s + i.precio * i.cantidad, 0).toFixed(2));
  const schema = useMemo(() => crearPedidoAsistidoSchema(total), [total]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      metodoPago: 'EFECTIVO',
      cobrarAhora: true,
      tipoComprobante: 'BOLETA',
      clienteDoc: '',
      clienteNombre: '',
      clienteDireccion: '',
      notasGenerales: '',
    },
  });

  const tipoComp = watch('tipoComprobante');

  const agregarPlato = (p) => {
    setServerError(null);
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.plato_id === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], cantidad: next[idx].cantidad + 1 };
        return next;
      }
      return [...prev, { plato_id: p.id, nombre: p.nombre, precio: Number(p.precio), cantidad: 1 }];
    });
  };

  const onSubmit = async (values) => {
    if (!items.length) return setServerError('Agrega al menos un plato.');
    setServerError(null);
    try {
      const { data } = await staffApi.post('/pedidos/asistido', {
        mesa_id: mesa.id,
        items: items.map((i) => ({ plato_id: i.plato_id, cantidad: i.cantidad })),
        metodo_pago: values.metodoPago,
        confirmar_pago_inmediato: values.cobrarAhora,
        tipo_comprobante: values.tipoComprobante,
        cliente_doc: values.clienteDoc || '',
        cliente_nombre: values.clienteNombre || '',
        cliente_direccion: values.clienteDireccion || '',
        notas_generales: values.notasGenerales || null,
      });
      onCreated(data.pedido);
    } catch (err) {
      setServerError(extractErrorMessage(err));
    }
  };

  const platosFiltrados = carta.filter((p) =>
    p.nombre.toLowerCase().includes(busq.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between bg-[#171412] px-5 py-4 text-[#FAF7F2]">
          <h3 className="font-display text-2xl font-semibold">
            Pedido Asistido · Piso {mesa.piso_numero} · {mesa.codigo}
          </h3>
          <button onClick={onClose}>
            <X className="h-5 w-5 text-stone-400 hover:text-white" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 p-5 md:grid-cols-2">
          <div className="space-y-2.5">
            <input
              type="text"
              value={busq}
              onChange={(e) => setBusq(e.target.value)}
              placeholder="Buscar plato o bebida..."
              className="w-full rounded-xl border border-[#DFD7CB] px-3 py-2 text-xs"
            />
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {platosFiltrados.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => agregarPlato(p)}
                  className="flex w-full items-center justify-between rounded-xl border border-[#E8E1D7] px-3 py-2 text-left text-xs hover:border-[#7C1D24] hover:bg-[#FBF2F2]/50"
                >
                  <span className="font-bold text-[#171412]">{p.nombre}</span>
                  <span className="tabular-nums shrink-0 font-extrabold text-[#7C1D24]">
                    {formatSoles(p.precio)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-[#E8E1D7] bg-[#FAF7F2] p-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Platos seleccionados
              </p>
              {items.length === 0 ? (
                <p className="text-xs text-stone-400">Toca los platos de la izquierda</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {items.map((it) => (
                    <li key={it.plato_id} className="flex items-center justify-between">
                      <span>
                        <strong>{it.cantidad}x</strong> {it.nombre}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((x) => x.plato_id !== it.plato_id))
                        }
                        className="font-semibold text-[#7C1D24] hover:underline"
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="tabular-nums mt-2 border-t border-[#E8E1D7] pt-2 text-right text-sm font-extrabold text-[#7C1D24]">
                Total: {formatSoles(total)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                {...register('metodoPago')}
                className="rounded-xl border border-[#DFD7CB] px-2.5 py-2 text-xs font-semibold"
              >
                <option value="EFECTIVO">Efectivo</option>
                <option value="POS_MOZO">POS en Mesa</option>
                <option value="YAPE">Yape</option>
                <option value="PLIN">Plin</option>
              </select>
              <select
                {...register('tipoComprobante')}
                className="rounded-xl border border-[#DFD7CB] px-2.5 py-2 text-xs font-semibold"
              >
                <option value="BOLETA">Boleta (B001)</option>
                <option value="FACTURA">Factura (F001)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <input
                  type="text"
                  maxLength={tipoComp === 'FACTURA' ? 11 : 8}
                  {...register('clienteDoc')}
                  placeholder={tipoComp === 'FACTURA' ? 'RUC (11 dígitos)*' : 'DNI (opcional)'}
                  className={`w-full rounded-xl border px-2.5 py-2 text-xs ${
                    errors.clienteDoc ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
                  }`}
                />
                <FormError error={errors.clienteDoc} />
              </div>
              <div>
                <input
                  type="text"
                  {...register('clienteNombre')}
                  placeholder={tipoComp === 'FACTURA' ? 'Razón Social*' : 'Nombre (opcional)'}
                  className={`w-full rounded-xl border px-2.5 py-2 text-xs ${
                    errors.clienteNombre ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
                  }`}
                />
                <FormError error={errors.clienteNombre} />
              </div>
            </div>

            {tipoComp === 'FACTURA' && (
              <div>
                <input
                  type="text"
                  {...register('clienteDireccion')}
                  placeholder="Dirección Fiscal *"
                  className={`w-full rounded-xl border px-2.5 py-2 text-xs ${
                    errors.clienteDireccion ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
                  }`}
                />
                <FormError error={errors.clienteDireccion} />
              </div>
            )}

            <input
              type="text"
              {...register('notasGenerales')}
              placeholder="Notas para cocina (opcional)"
              className="w-full rounded-xl border border-[#DFD7CB] px-2.5 py-2 text-xs"
            />

            <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
              <input
                type="checkbox"
                {...register('cobrarAhora')}
                className="h-4 w-4 accent-[#1E6B52]"
              />
              Cobro recibido ahora (emite comprobante y envía directo a Cocina)
            </label>

            {serverError && <p className="text-xs font-bold text-[#7C1D24]">{serverError}</p>}

            <button
              type="submit"
              disabled={isSubmitting || !items.length}
              className="w-full rounded-full bg-[#7C1D24] py-3 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#5C141A] disabled:bg-stone-300"
            >
              {isSubmitting ? 'Registrando...' : `Registrar Pedido (${formatSoles(total)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
