import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BarChart3,
  UtensilsCrossed,
  QrCode,
  Users,
  Calendar,
  Plus,
  Pencil,
  Trash2,
  Download,
  Printer,
  RefreshCw,
  ExternalLink,
  Bot,
  X,
  Receipt,
  Building2,
  Wifi,
  UserCheck,
  XCircle,
  Search,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import StaffLayout from '../../layouts/StaffLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { staffApi, extractErrorMessage } from '../../api/client.js';
import { formatSoles } from '../../utils/format.js';
import { BrandEmblem } from '../../components/BrandMark.jsx';
import DishImage from '../../components/DishImage.jsx';
import FormError from '../../components/FormError.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import { DashboardSkeleton, TableRowsSkeleton } from '../../components/Skeletons.jsx';
import {
  platoFormSchema,
  crearMesaSchema,
  crearUsuarioSchema,
} from '../../validations/schemas.js';

const BADGE_RESERVA = {
  PENDIENTE: 'bg-amber-100 text-amber-800',
  CONFIRMADA: 'bg-emerald-100 text-emerald-800',
  CHECKIN: 'bg-sky-100 text-sky-800',
  COMPLETADA: 'bg-stone-200 text-stone-700',
  CANCELADA: 'bg-red-100 text-red-700',
  NO_SHOW: 'bg-stone-200 text-stone-600',
};

export default function AdminPage() {
  const { token } = useAuth();
  const { socket, connected } = useSocket(token);

  const [tab, setTab] = useState('dashboard'); // dashboard | reservas | carta | mesas | usuarios
  const [toast, setToast] = useState(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 4500);
  }, []);

  return (
    <StaffLayout
      title="Panel de Administración"
      subtitle="Analítica SQL, gestión de reservas, carta criolla/parrillas, códigos QR y personal"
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

      {/* Sub-navegación editorial (carrusel táctil en móvil, barra limpia en escritorio) */}
      <div className="no-scrollbar mb-6 flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-[#E8E1D7] bg-white p-1.5 shadow-2xs sm:inline-flex sm:rounded-full">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
          { id: 'reservas', label: 'Reservas', icon: Calendar },
          { id: 'carta', label: 'Gestión de Carta', icon: UtensilsCrossed },
          { id: 'mesas', label: 'Pisos, Mesas y QR', icon: QrCode },
          { id: 'usuarios', label: 'Personal y Roles', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition sm:rounded-full ${
                tab === item.id
                  ? 'bg-[#171412] text-[#D5AB67] shadow-xs'
                  : 'text-stone-600 hover:bg-[#FAF7F2] hover:text-[#171412]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'dashboard' && <DashboardTab />}
      {tab === 'reservas' && <ReservasAdminTab socket={socket} showToast={showToast} />}
      {tab === 'carta' && <CartaAdminTab showToast={showToast} />}
      {tab === 'mesas' && <MesasQrTab showToast={showToast} />}
      {tab === 'usuarios' && <UsuariosTab showToast={showToast} />}
    </StaffLayout>
  );
}

/* ============================================================================
   1. DASHBOARD Y REPORTES SQL
   ============================================================================ */
function DashboardTab() {
  const [periodo, setPeriodo] = useState('hoy');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.get(`/admin/dashboard?periodo=${periodo}`);
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [periodo]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (loading || !data) {
    return <DashboardSkeleton />;
  }

  const maxVentaPiso = Math.max(
    1,
    ...(data.ventas_por_piso || []).map((p) => Number(p.ventas || 0))
  );
  const totalVentasPisos = (data.ventas_por_piso || []).reduce(
    (acc, p) => acc + Number(p.ventas || 0),
    0
  );
  const maxVentaDia = Math.max(
    1,
    ...(data.ventas_ultimos_7_dias || []).map((d) => Number(d.ventas || 0))
  );
  const totalMetodos = (data.ventas_por_metodo || []).reduce(
    (acc, m) => acc + Number(m.total || 0),
    0
  );

  // Tendencia comparando los últimos 2 días con ventas registradas
  const dias = data.ventas_ultimos_7_dias || [];
  let tendenciaPct = null;
  if (dias.length >= 2) {
    const ultimo = Number(dias[dias.length - 1]?.ventas || 0);
    const anterior = Number(dias[dias.length - 2]?.ventas || 0);
    if (anterior > 0) {
      tendenciaPct = Math.round(((ultimo - anterior) / anterior) * 100);
    }
  }

  const COLOR_METODO = {
    TARJETA: { bar: 'bg-[#1E6B52]', dot: 'bg-[#1E6B52]' },
    YAPE: { bar: 'bg-[#6B2D7B]', dot: 'bg-[#6B2D7B]' },
    PLIN: { bar: 'bg-[#0F5C5C]', dot: 'bg-[#0F5C5C]' },
    EFECTIVO: { bar: 'bg-[#B8863B]', dot: 'bg-[#B8863B]' },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9A6E2D]">
            Inteligencia Comercial
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#171412]">
            Indicadores del Restaurante
          </h2>
        </div>
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'hoy', label: 'Hoy' },
            { id: '7d', label: '7 días' },
            { id: '30d', label: '30 días' },
            { id: 'todo', label: 'Histórico' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriodo(p.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                periodo === p.id
                  ? 'bg-[#7C1D24] text-white'
                  : 'border border-[#E8E1D7] bg-white text-stone-600 hover:border-[#B8863B]'
              }`}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={cargar}
            title="Actualizar reportes"
            className="shrink-0 rounded-full border border-[#E8E1D7] bg-white p-2 text-stone-600 hover:border-[#B8863B]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl bg-gradient-to-br from-[#171412] via-[#261416] to-[#3B1418] p-5 text-[#FAF7F2] shadow-sm ring-1 ring-[#B8863B]/30 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#D5AB67]">
              Ventas Confirmadas
            </p>
            {tendenciaPct !== null && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  tendenciaPct >= 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-red-500/25 text-red-200'
                }`}
              >
                {tendenciaPct >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {tendenciaPct >= 0 ? `+${tendenciaPct}%` : `${tendenciaPct}%`}
              </span>
            )}
          </div>
          <p className="tabular-nums mt-1.5 text-2xl font-extrabold">
            {formatSoles(data.kpis.ventas_totales)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-stone-300">
            {data.kpis.total_pedidos_pagados} ped. · Prom. {formatSoles(data.kpis.ticket_promedio)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
            <Receipt className="h-3.5 w-3.5 text-[#B8863B]" /> IGV 18%
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#171412]">
            {formatSoles(data.kpis.total_igv)}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            {data.kpis.total_boletas} Bol · {data.kpis.total_facturas} Fact
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
            <Building2 className="h-3.5 w-3.5 text-[#7C1D24]" /> Mesas Activas
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#171412]">
            {data.mesas.ocupadas} / {data.mesas.total}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#1E6B52]">
            {data.mesas.disponibles} disponibles ahora
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
            <Calendar className="h-3.5 w-3.5 text-[#7C1D24]" /> Reservas Hoy
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#171412]">
            {data.reservas_stats?.hoy_activas ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            {data.reservas_stats?.comensales_hoy ?? 0} comensales esperados
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
            <Bot className="h-3.5 w-3.5 text-[#B8863B]" /> SaborBot
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#171412]">
            {data.chatbot_stats.consultas}
          </p>
          <p className="mt-1 text-[11px] text-stone-500">
            IA: {data.chatbot_stats.con_gemini} · Local: {data.chatbot_stats.con_local}
          </p>
        </div>
      </div>

      {/* Gráficos / Tablas */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <h3 className="font-display mb-4 text-xl font-semibold text-[#171412]">
            Rendimiento por Piso (1, 2 y 3)
          </h3>
          <div className="space-y-4">
            {(data.ventas_por_piso || []).map((p) => {
              const pct = Math.round((Number(p.ventas || 0) / maxVentaPiso) * 100);
              const share =
                totalVentasPisos > 0
                  ? Math.round((Number(p.ventas || 0) / totalVentasPisos) * 100)
                  : 0;
              return (
                <div key={p.piso_numero}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-bold text-[#171412]">
                      Piso {p.piso_numero} · {p.piso_nombre}
                    </span>
                    <span className="tabular-nums shrink-0 font-extrabold text-[#7C1D24]">
                      {formatSoles(p.ventas)}{' '}
                      <span className="font-semibold text-stone-400">
                        ({share}% · {p.pedidos} ped.)
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#F3EDE3]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#B8863B] to-[#7C1D24] transition-all duration-500"
                      style={{ width: `${Math.max(pct, p.ventas > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gráfico de barras últimos 7 días */}
          <div className="mt-6 border-t border-[#F0EAE0] pt-5">
            <h4 className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
              Tendencia de Ventas (Últimos 7 días)
            </h4>
            {(data.ventas_ultimos_7_dias || []).length === 0 ? (
              <p className="py-4 text-center text-xs text-stone-400">
                Aún no hay histórico diario de ventas.
              </p>
            ) : (
              <div className="flex h-36 items-end gap-2 pt-4">
                {data.ventas_ultimos_7_dias.map((d) => {
                  const hPct = Math.max(14, Math.round((Number(d.ventas) / maxVentaDia) * 100));
                  return (
                    <div
                      key={d.fecha}
                      title={`${d.fecha}: ${formatSoles(d.ventas)}`}
                      className="group flex flex-1 flex-col items-center gap-1.5"
                    >
                      <span className="tabular-nums text-[10px] font-bold text-[#7C1D24] transition group-hover:scale-110">
                        S/ {Math.round(Number(d.ventas))}
                      </span>
                      <div className="flex h-22 w-full items-end rounded-lg bg-[#FAF7F2] p-1 ring-1 ring-[#F0EAE0]">
                        <div
                          className="w-full rounded-md bg-gradient-to-t from-[#7C1D24] to-[#B8863B] transition-all duration-500 group-hover:brightness-110"
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span className="tabular-nums text-[10px] font-semibold text-stone-500">
                        {d.fecha.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-[#F0EAE0] pt-4">
            <h4 className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
              Distribución por Método de Pago
            </h4>
            {(data.ventas_por_metodo || []).length === 0 ? (
              <span className="text-xs text-stone-400">Sin ventas en este periodo</span>
            ) : (
              <div className="space-y-3">
                {/* Barra proporcional apilada */}
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3EDE3]">
                  {data.ventas_por_metodo.map((m) => {
                    const pct =
                      totalMetodos > 0 ? Math.max(4, (Number(m.total) / totalMetodos) * 100) : 0;
                    const color = COLOR_METODO[m.metodo_pago]?.bar || 'bg-stone-500';
                    return (
                      <div
                        key={m.metodo_pago}
                        style={{ width: `${pct}%` }}
                        title={`${m.metodo_pago}: ${formatSoles(m.total)}`}
                        className={`h-full transition-all duration-500 ${color}`}
                      />
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {data.ventas_por_metodo.map((m) => {
                    const pct =
                      totalMetodos > 0 ? Math.round((Number(m.total) / totalMetodos) * 100) : 0;
                    const dot = COLOR_METODO[m.metodo_pago]?.dot || 'bg-stone-500';
                    return (
                      <div
                        key={m.metodo_pago}
                        className="tabular-nums flex items-center justify-between rounded-xl border border-[#E8E1D7] bg-[#FAF7F2] px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-1.5 font-bold text-stone-700">
                          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                          {m.metodo_pago}
                        </span>
                        <div className="text-right">
                          <p className="font-extrabold text-[#171412]">{formatSoles(m.total)}</p>
                          <p className="text-[10px] text-stone-400">
                            {pct}% · {m.cantidad} op.
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <h3 className="font-display mb-4 text-xl font-semibold text-[#171412]">
            Top Platos y Bebidas Más Vendidos
          </h3>
          {(data.top_platos || []).length === 0 ? (
            <p className="py-12 text-center text-xs text-stone-400">
              Aún no hay ventas confirmadas en este periodo.
            </p>
          ) : (
            <div className="divide-y divide-[#F3EDE3]">
              {data.top_platos.map((pl, idx) => (
                <div key={pl.id} className="flex items-center justify-between py-3 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F6ECDA] text-[11px] font-extrabold text-[#9A6E2D]">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="font-bold text-[#171412]">{pl.nombre}</p>
                      <p className="text-[11px] text-stone-400">{pl.categoria_nombre}</p>
                    </div>
                  </div>
                  <div className="tabular-nums text-right">
                    <p className="font-extrabold text-[#7C1D24]">{formatSoles(pl.ingresos)}</p>
                    <p className="text-[11px] text-stone-500">{pl.unidades_vendidas} und.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. GESTIÓN DE RESERVAS (3 PISOS)
   ============================================================================ */
function ReservasAdminTab({ socket, showToast }) {
  const [reservas, setReservas] = useState([]);
  const [fecha, setFecha] = useState('');
  const [pisoNumero, setPisoNumero] = useState('');
  const [estado, setEstado] = useState('');
  const [busyId, setBusyId] = useState(null);

  const cargar = useCallback(async () => {
    const params = new URLSearchParams();
    if (fecha) params.set('fecha', fecha);
    if (pisoNumero) params.set('pisoNumero', pisoNumero);
    if (estado) params.set('estado', estado);
    const { data } = await staffApi.get(`/reservas?${params.toString()}`);
    setReservas(data.reservas || []);
  }, [fecha, pisoNumero, estado]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (r) => {
      showToast(`📅 Nueva reserva ${r.codigo} · Piso ${r.piso_numero} (${r.nombre_cliente})`);
      cargar();
    };
    socket.on('reserva:nueva', onNew);
    socket.on('reserva:actualizada', cargar);
    return () => {
      socket.off('reserva:nueva', onNew);
      socket.off('reserva:actualizada', cargar);
    };
  }, [socket, cargar, showToast]);

  const cambiarEstado = async (r, nuevoEstado) => {
    setBusyId(r.id);
    try {
      const { data } = await staffApi.patch(`/reservas/${r.id}/estado`, { estado: nuevoEstado });
      showToast(data.mensaje);
      cargar();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-stone-500">Fecha</label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-stone-500">Piso</label>
            <select
              value={pisoNumero}
              onChange={(e) => setPisoNumero(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="">Todos los pisos</option>
              <option value="1">Piso 1</option>
              <option value="2">Piso 2</option>
              <option value="3">Piso 3</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-stone-500">Estado</label>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="">Todos</option>
              <option value="CONFIRMADA">Confirmada</option>
              <option value="CHECKIN">Check-in</option>
              <option value="COMPLETADA">Completada</option>
              <option value="CANCELADA">Cancelada</option>
              <option value="NO_SHOW">No asistió</option>
            </select>
          </div>
          {(fecha || pisoNumero || estado) && (
            <button
              onClick={() => {
                setFecha('');
                setPisoNumero('');
                setEstado('');
              }}
              className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100"
            >
              Limpiar
            </button>
          )}
        </div>

        <button
          onClick={cargar}
          className="flex items-center gap-1.5 rounded-xl bg-[#141210] px-4 py-2 text-xs font-bold text-amber-400"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Actualizar
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase">
              <th className="p-3">Código</th>
              <th className="p-3">Fecha y Hora</th>
              <th className="p-3">Piso / Mesa</th>
              <th className="p-3">Cliente</th>
              <th className="p-3">Pers.</th>
              <th className="p-3">Estado</th>
              <th className="p-3 text-right">Gestión</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {reservas.map((r) => (
              <tr key={r.id} className="hover:bg-stone-50/70">
                <td className="p-3 font-mono font-extrabold text-stone-900">{r.codigo}</td>
                <td className="p-3 font-semibold text-stone-700">
                  {r.fecha_reserva} · {r.hora_reserva}
                </td>
                <td className="p-3">
                  <span className="rounded bg-[#141210] px-2 py-0.5 text-[11px] font-bold text-amber-400">
                    Piso {r.piso_numero} · {r.mesa_codigo || 'Sin asignar'}
                  </span>
                </td>
                <td className="p-3">
                  <p className="font-bold text-stone-900">{r.nombre_cliente}</p>
                  <p className="text-[11px] text-stone-500">
                    {r.telefono} {r.email ? `· ${r.email}` : ''}
                  </p>
                  {r.notas && <p className="mt-0.5 text-[11px] text-amber-800">Nota: {r.notas}</p>}
                </td>
                <td className="p-3 font-bold">{r.cantidad_personas}</td>
                <td className="p-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      BADGE_RESERVA[r.estado] || 'bg-stone-100'
                    }`}
                  >
                    {r.estado}
                  </span>
                </td>
                <td className="p-3 text-right">
                  <div className="inline-flex gap-1.5">
                    {['PENDIENTE', 'CONFIRMADA'].includes(r.estado) && (
                      <>
                        <button
                          disabled={busyId === r.id}
                          onClick={() => cambiarEstado(r, 'CHECKIN')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Check-in
                        </button>
                        <button
                          disabled={busyId === r.id}
                          onClick={() => cambiarEstado(r, 'CANCELADA')}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50"
                          title="Cancelar reserva"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    {r.estado === 'CHECKIN' && (
                      <button
                        disabled={busyId === r.id}
                        onClick={() => cambiarEstado(r, 'COMPLETADA')}
                        className="rounded-lg bg-[#141210] px-2.5 py-1.5 text-[11px] font-bold text-amber-400"
                      >
                        Completar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {reservas.length === 0 && (
              <tr>
                <td colSpan={7} className="p-10 text-center text-stone-400">
                  No hay reservas registradas para los filtros seleccionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   3. GESTIÓN DE CARTA (PLATOS, INGREDIENTES, ETIQUETAS)
   ============================================================================ */
function CartaAdminTab({ showToast }) {
  const [platos, setPlatos] = useState([]);
  const [meta, setMeta] = useState({ categorias: [], ingredientes: [], etiquetas: [] });
  const [modalPlato, setModalPlato] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [catFiltro, setCatFiltro] = useState('TODAS');
  const [estadoFiltro, setEstadoFiltro] = useState('TODOS');
  const [confirmEliminar, setConfirmEliminar] = useState(null);
  const [eliminando, setEliminando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [cRes, mRes] = await Promise.all([
        staffApi.get('/carta'),
        staffApi.get('/carta/metadata'),
      ]);
      setPlatos(cRes.data.platos || []);
      setMeta(mRes.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const toggleDisp = async (plato) => {
    await staffApi.patch(`/carta/platos/${plato.id}/disponibilidad`, {
      disponible: !plato.disponible,
    });
    showToast(`Disponibilidad de "${plato.nombre}" actualizada.`);
    cargar();
  };

  const confirmarEliminarPlato = async () => {
    if (!confirmEliminar) return;
    setEliminando(true);
    try {
      await staffApi.delete(`/carta/platos/${confirmEliminar.id}`);
      showToast(`"${confirmEliminar.nombre}" desactivado.`);
      setConfirmEliminar(null);
      cargar();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setEliminando(false);
    }
  };

  const platosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return platos.filter((pl) => {
      if (catFiltro !== 'TODAS' && String(pl.categoria_id) !== String(catFiltro)) return false;
      if (estadoFiltro === 'DISPONIBLE' && !pl.disponible) return false;
      if (estadoFiltro === 'AGOTADO' && pl.disponible) return false;
      if (q) {
        const texto = `${pl.nombre} ${pl.categoria_nombre} ${(pl.etiquetas || [])
          .map((e) => e.nombre)
          .join(' ')}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [platos, busqueda, catFiltro, estadoFiltro]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-stone-900">
            Carta Digital ({platosFiltrados.length} de {platos.length} productos)
          </h2>
        </div>
        <button
          onClick={() => setModalPlato({})}
          className="flex items-center gap-1.5 rounded-full bg-[#7C1D24] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#5C141A]"
        >
          <Plus className="h-4 w-4" /> Nuevo Plato / Bebida
        </button>
      </div>

      {/* Buscador y filtros rápidos de Carta */}
      <div className="grid gap-2.5 rounded-2xl border border-[#E8E1D7] bg-white p-3.5 shadow-2xs sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar plato, categoría o etiqueta..."
            className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 py-2 pr-8 pl-10 text-xs focus:border-[#7C1D24] focus:bg-white focus:outline-none"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute top-2 right-2.5 text-stone-400 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          value={catFiltro}
          onChange={(e) => setCatFiltro(e.target.value)}
          className="rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 px-3 py-2 text-xs font-semibold text-stone-700 focus:border-[#7C1D24] focus:bg-white focus:outline-none sm:col-span-3"
        >
          <option value="TODAS">Todas las categorías</option>
          {(meta.categorias || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <select
          value={estadoFiltro}
          onChange={(e) => setEstadoFiltro(e.target.value)}
          className="rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 px-3 py-2 text-xs font-semibold text-stone-700 focus:border-[#7C1D24] focus:bg-white focus:outline-none sm:col-span-3"
        >
          <option value="TODOS">Todos los estados</option>
          <option value="DISPONIBLE">Solo disponibles</option>
          <option value="AGOTADO">Solo agotados</option>
        </select>
      </div>

      {loading ? (
        <TableRowsSkeleton rows={6} />
      ) : (
      <div className="overflow-x-auto rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase">
              <th className="p-3">Plato</th>
              <th className="p-3">Categoría</th>
              <th className="p-3">Precio (IGV incl.)</th>
              <th className="p-3">Parrilla / Porc.</th>
              <th className="p-3">Estado</th>
              <th className="p-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {platosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-stone-400">
                  No se encontraron platos con ese filtro.
                </td>
              </tr>
            ) : (
              platosFiltrados.map((pl) => (
                <tr key={pl.id} className="hover:bg-stone-50/70">
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <DishImage
                        src={pl.imagen_url}
                        alt={pl.nombre}
                        fallbackText={pl.nombre}
                        className="h-10 w-10 shrink-0 rounded-lg"
                      />
                      <div>
                        <p className="font-bold text-[#171412]">{pl.nombre}</p>
                        <p className="text-[11px] text-stone-400">
                          {(pl.etiquetas || []).map((e) => `#${e.nombre}`).join(' ')}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 font-semibold text-stone-700">{pl.categoria_nombre}</td>
                  <td className="tabular-nums p-3 font-extrabold text-[#7C1D24]">
                    {formatSoles(pl.precio)}
                  </td>
                  <td className="p-3 text-stone-600">
                    {pl.permite_termino ? '🔥 Con término · ' : ''}
                    {pl.porciones} pers. · {pl.tiempo_prep_min}m
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => toggleDisp(pl)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        pl.disponible
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {pl.disponible ? 'Disponible' : 'Agotado'}
                    </button>
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        onClick={() => setModalPlato(pl)}
                        className="rounded-lg bg-stone-100 p-1.5 text-stone-700 hover:bg-amber-100"
                        title="Editar"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmEliminar(pl)}
                        className="rounded-lg bg-stone-100 p-1.5 text-red-700 hover:bg-red-100"
                        title="Desactivar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      <ConfirmModal
        open={Boolean(confirmEliminar)}
        title={`¿Desactivar "${confirmEliminar?.nombre}"?`}
        description="El plato dejará de mostrarse en la carta digital de los clientes, pero el historial de pedidos pasados se conserva intacto."
        confirmText="Sí, desactivar"
        tone="danger"
        loading={eliminando}
        onConfirm={confirmarEliminarPlato}
        onCancel={() => setConfirmEliminar(null)}
      />

      {modalPlato && (
        <PlatoFormModal
          plato={modalPlato.id ? modalPlato : null}
          meta={meta}
          onClose={() => setModalPlato(null)}
          onSaved={() => {
            setModalPlato(null);
            showToast('Plato guardado correctamente.');
            cargar();
          }}
        />
      )}
    </div>
  );
}

function PlatoFormModal({ plato, meta, onClose, onSaved }) {
  const [ingredientesIds, setIngredientesIds] = useState(
    (plato?.ingredientes || []).map((i) => i.id)
  );
  const [etiquetasIds, setEtiquetasIds] = useState((plato?.etiquetas || []).map((e) => e.id));
  const [serverError, setServerError] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(platoFormSchema),
    mode: 'onTouched',
    defaultValues: {
      categoria_id: plato?.categoria_id || meta.categorias[0]?.id || 1,
      nombre: plato?.nombre || '',
      descripcion: plato?.descripcion || '',
      precio: plato?.precio || '',
      tiempo_prep_min: plato?.tiempo_prep_min || 15,
      porciones: plato?.porciones || 1,
      permite_termino: Boolean(plato?.permite_termino),
      imagen_url: plato?.imagen_url || '',
      disponible: plato ? Boolean(plato.disponible) : true,
      destacado: Boolean(plato?.destacado),
    },
  });

  const toggleId = (setter, id) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      const payload = {
        ...values,
        imagen_url: values.imagen_url || null,
        ingredientes: ingredientesIds.map((id) => ({ ingrediente_id: id })),
        etiquetas_ids: etiquetasIds,
      };
      if (plato?.id) {
        await staffApi.put(`/carta/platos/${plato.id}`, payload);
      } else {
        await staffApi.post('/carta/platos', payload);
      }
      onSaved();
    } catch (err) {
      setServerError(extractErrorMessage(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl border border-[#E8E1D7] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl font-semibold text-[#171412]">
            {plato ? `Editar: ${plato.nombre}` : 'Nuevo Plato / Bebida'}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5 text-stone-400" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">Nombre *</label>
            <input
              {...register('nombre')}
              className={`w-full rounded-xl border px-3 py-2 text-xs ${
                errors.nombre ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={errors.nombre} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Categoría *</label>
            <select
              {...register('categoria_id')}
              className="w-full rounded-xl border border-[#DFD7CB] px-3 py-2 text-xs"
            >
              {meta.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <FormError error={errors.categoria_id} />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">Descripción *</label>
          <textarea
            rows={2}
            {...register('descripcion')}
            className={`w-full rounded-xl border px-3 py-2 text-xs ${
              errors.descripcion ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
            }`}
          />
          <FormError error={errors.descripcion} />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold">Precio S/ (IGV incl.) *</label>
            <input
              type="number"
              step="0.50"
              {...register('precio')}
              className={`tabular-nums w-full rounded-xl border px-3 py-2 text-xs font-bold ${
                errors.precio ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={errors.precio} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Prep. (min)</label>
            <input
              type="number"
              {...register('tiempo_prep_min')}
              className={`tabular-nums w-full rounded-xl border px-3 py-2 text-xs ${
                errors.tiempo_prep_min ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={errors.tiempo_prep_min} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Porciones</label>
            <input
              type="number"
              {...register('porciones')}
              className={`tabular-nums w-full rounded-xl border px-3 py-2 text-xs ${
                errors.porciones ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={errors.porciones} />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">URL de Imagen (opcional)</label>
          <input
            {...register('imagen_url')}
            placeholder="https://..."
            className={`w-full rounded-xl border px-3 py-2 text-xs ${
              errors.imagen_url ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
            }`}
          />
          <FormError error={errors.imagen_url} />
        </div>

        <div className="flex flex-wrap gap-4 text-xs font-semibold">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" {...register('permite_termino')} />
            Permite elegir término de carne (Parrilla)
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" {...register('destacado')} />
            Plato Destacado
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" {...register('disponible')} />
            Disponible hoy
          </label>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold">
            Etiquetas (usadas por SaborBot y filtros)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {meta.etiquetas.map((et) => {
              const sel = etiquetasIds.includes(et.id);
              return (
                <button
                  type="button"
                  key={et.id}
                  onClick={() => toggleId(setEtiquetasIds, et.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    sel ? 'bg-[#B8863B] text-[#171412]' : 'bg-[#F3EDE3] text-stone-600'
                  }`}
                >
                  #{et.nombre}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold">Ingredientes y Alérgenos</label>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#E8E1D7] p-2">
            {meta.ingredientes.map((ing) => {
              const sel = ingredientesIds.includes(ing.id);
              return (
                <button
                  type="button"
                  key={ing.id}
                  onClick={() => toggleId(setIngredientesIds, ing.id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    sel
                      ? ing.es_alergeno
                        ? 'bg-[#7C1D24] text-white'
                        : 'bg-[#171412] text-[#D5AB67]'
                      : 'bg-[#FAF7F2] text-stone-700'
                  }`}
                >
                  {ing.es_alergeno ? '⚠ ' : ''}
                  {ing.nombre}
                </button>
              );
            })}
          </div>
        </div>

        {serverError && <p className="text-xs font-bold text-[#7C1D24]">{serverError}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-full bg-[#7C1D24] py-3 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#5C141A]"
        >
          {isSubmitting ? 'Guardando...' : 'Guardar Plato'}
        </button>
      </form>
    </div>
  );
}

/* ============================================================================
   4. PISOS, MESAS Y GENERADOR DE CÓDIGOS QR (CON DETECCIÓN DE IP WI-FI)
   ============================================================================ */
function MesasQrTab({ showToast }) {
  const [pisos, setPisos] = useState([]);
  const [mesas, setMesas] = useState([]);
  const [redUrls, setRedUrls] = useState([]);
  const [baseUrlQr, setBaseUrlQr] = useState(window.location.origin);
  const [qrModal, setQrModal] = useState(null);

  const mesaForm = useForm({
    resolver: zodResolver(crearMesaSchema),
    mode: 'onTouched',
    defaultValues: { piso_id: 1, numero: 7, capacidad: 4 },
  });

  const cargar = useCallback(async () => {
    const [pRes, mRes, rRes] = await Promise.all([
      staffApi.get('/pisos'),
      staffApi.get('/pisos/mesas'),
      staffApi.get('/pisos/red-local').catch(() => ({ data: { urls: [] } })),
    ]);
    setPisos(pRes.data.pisos || []);
    setMesas(mRes.data.mesas || []);
    const urlsDetectadas = rRes.data?.urls || [];
    setRedUrls(urlsDetectadas);
    if (window.location.hostname === 'localhost' && urlsDetectadas.length > 0) {
      setBaseUrlQr(urlsDetectadas[0].url);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const [confirmRegenMesa, setConfirmRegenMesa] = useState(null);
  const [regenerando, setRegenerando] = useState(false);

  const abrirQr = async (mesaId) => {
    const cleanBase = baseUrlQr.trim().replace(/\/$/, '') || window.location.origin;
    const { data } = await staffApi.get(
      `/pisos/mesas/${mesaId}/qr?baseUrl=${encodeURIComponent(cleanBase)}`
    );
    setQrModal(data);
  };

  const confirmarRegenerarQr = async () => {
    if (!confirmRegenMesa) return;
    setRegenerando(true);
    try {
      await staffApi.post(`/pisos/mesas/${confirmRegenMesa.id}/regenerar-qr`);
      showToast(`Token QR de ${confirmRegenMesa.codigo} regenerado.`);
      const mesaId = confirmRegenMesa.id;
      setConfirmRegenMesa(null);
      await cargar();
      abrirQr(mesaId);
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setRegenerando(false);
    }
  };

  const onCrearMesa = async (values) => {
    try {
      await staffApi.post('/pisos/mesas', values);
      showToast('Mesa creada con código QR único.');
      mesaForm.reset({ piso_id: values.piso_id, numero: values.numero + 1, capacidad: 4 });
      cargar();
    } catch (err) {
      showToast(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E6CFA3] bg-[#FBF4E6]/70 p-4 lg:col-span-7">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#7A5420]">
            <Wifi className="h-4 w-4 text-[#B8863B]" />
            URL base para generar los Códigos QR físicos de cada mesa
          </div>
          <p className="mt-1 text-[11px] text-[#7A5420]/85">
            Usa tu IP de red local (ej. <code>http://192.168.x.x:5173</code>) para que cualquier
            celular en el mismo Wi-Fi escanee el QR de la mesa y abra directo su carta sin elegir
            número de mesa.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={baseUrlQr}
              onChange={(e) => setBaseUrlQr(e.target.value)}
              className="min-w-[230px] flex-1 rounded-xl border border-[#E6CFA3] bg-white px-3 py-2 font-mono text-xs font-semibold text-[#171412]"
            />
            {redUrls.map((u) => (
              <button
                key={u.ip}
                type="button"
                onClick={() => setBaseUrlQr(u.url)}
                className={`rounded-full px-3 py-2 text-[11px] font-bold transition ${
                  baseUrlQr === u.url
                    ? 'bg-[#171412] text-[#D5AB67]'
                    : 'bg-white text-stone-700 ring-1 ring-[#E6CFA3] hover:bg-[#F6ECDA]'
                }`}
              >
                Wi-Fi: {u.ip}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setBaseUrlQr(window.location.origin)}
              className="rounded-full bg-white px-3 py-2 text-[11px] font-bold text-stone-700 ring-1 ring-[#DFD7CB] hover:bg-[#FAF7F2]"
            >
              Localhost
            </button>
          </div>
        </div>

        {/* Crear nueva mesa con React Hook Form + Zod */}
        <form
          onSubmit={mesaForm.handleSubmit(onCrearMesa)}
          noValidate
          className="flex flex-wrap items-start gap-3 rounded-2xl border border-[#E8E1D7] bg-white p-4 shadow-2xs lg:col-span-5"
        >
          <div className="min-w-[130px] flex-1">
            <label className="mb-1 block text-[11px] font-bold text-stone-600">Piso</label>
            <select
              {...mesaForm.register('piso_id')}
              className="w-full rounded-xl border border-[#DFD7CB] px-3 py-2 text-xs font-semibold"
            >
              {pisos.map((p) => (
                <option key={p.id} value={p.id}>
                  Piso {p.numero} · {p.nombre}
                </option>
              ))}
            </select>
            <FormError error={mesaForm.formState.errors.piso_id} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-stone-600">Nro.</label>
            <input
              type="number"
              {...mesaForm.register('numero')}
              className={`tabular-nums w-16 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                mesaForm.formState.errors.numero ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={mesaForm.formState.errors.numero} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-stone-600">Cap.</label>
            <input
              type="number"
              {...mesaForm.register('capacidad')}
              className={`tabular-nums w-16 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                mesaForm.formState.errors.capacidad ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
              }`}
            />
            <FormError error={mesaForm.formState.errors.capacidad} />
          </div>
          <button
            type="submit"
            disabled={mesaForm.formState.isSubmitting}
            className="mt-5 flex items-center gap-1 rounded-full bg-[#7C1D24] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5C141A]"
          >
            <Plus className="h-4 w-4" /> Crear Mesa
          </button>
        </form>
      </div>

      {/* Mesas agrupadas por los 3 pisos */}
      {pisos.map((piso) => {
        const mesasPiso = mesas.filter((m) => m.piso_id === piso.id);
        return (
          <div key={piso.id} className="space-y-3">
            <h3 className="font-display text-lg font-bold text-stone-900">
              Piso {piso.numero}: {piso.nombre}{' '}
              <span className="font-sans text-xs font-semibold text-stone-500">
                ({mesasPiso.length} mesas)
              </span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mesasPiso.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs"
                >
                  <div>
                    <p className="text-base font-extrabold text-stone-900">{m.codigo}</p>
                    <p className="text-xs text-stone-500">
                      {m.capacidad} pers. · <span className="font-bold">{m.estado}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => abrirQr(m.id)}
                      className="flex items-center gap-1.5 rounded-xl bg-[#141210] px-3 py-2 text-xs font-bold text-amber-400 hover:bg-stone-800"
                    >
                      <QrCode className="h-3.5 w-3.5" /> QR Mesa
                    </button>
                    <a
                      href={`/mesa/${m.qr_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-100"
                      title="Probar vista Cliente de esta mesa en nueva pestaña"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {/* Modal QR Imprimible (Hablador de Mesa) */}
      {/* Modal QR Imprimible (Hablador Editorial de Alta Gastronomía) */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="no-print flex items-center justify-between bg-[#171412] px-5 py-3.5 text-[#FAF7F2]">
              <span className="text-sm font-bold">Hablador QR · {qrModal.mesa.codigo}</span>
              <button onClick={() => setQrModal(null)}>
                <X className="h-5 w-5 text-stone-400 hover:text-white" />
              </button>
            </div>
            <div className="printable-area p-6 text-center">
              <div className="rounded-2xl border-2 border-[#B8863B]/70 bg-[#FAF7F2] p-5">
                <div className="flex justify-center">
                  <BrandEmblem size={44} variant="burgundy" />
                </div>
                <h4 className="font-display mt-2.5 text-3xl font-semibold text-[#171412]">
                  El Buen Sabor
                </h4>
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7C1D24]">
                  Piso {qrModal.mesa.piso_numero} · {qrModal.mesa.piso_nombre}
                </p>

                <div className="divider-gold my-3.5" />

                <div className="inline-block rounded-2xl border border-[#E8E1D7] bg-white p-3 shadow-xs">
                  <img src={qrModal.qrDataUrl} alt="QR Mesa" className="mx-auto h-48 w-48" />
                </div>

                <p className="mt-3 font-mono text-2xl font-extrabold tracking-wider text-[#171412]">
                  {qrModal.mesa.codigo}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-600">
                  Escanea este código desde tu mesa para explorar la carta, consultar a SaborBot y
                  seguir tu pedido en tiempo real.
                </p>
              </div>
              <p className="no-print mt-3 truncate rounded-lg bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-[10px] text-stone-500 ring-1 ring-[#E8E1D7]">
                {qrModal.url}
              </p>
            </div>
            <div className="no-print flex gap-2 border-t border-[#F0EAE0] bg-[#FAF7F2] p-4">
              <a
                href={qrModal.qrDataUrl}
                download={`QR-${qrModal.mesa.codigo}.png`}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#171412] py-2.5 text-xs font-bold text-[#D5AB67]"
              >
                <Download className="h-4 w-4" /> PNG
              </a>
              <button
                onClick={() => window.print()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#7C1D24] py-2.5 text-xs font-bold text-white hover:bg-[#5C141A]"
              >
                <Printer className="h-4 w-4" /> Imprimir
              </button>
              <button
                onClick={() => setConfirmRegenMesa(qrModal.mesa)}
                className="rounded-full border border-[#DFD7CB] bg-white px-3 text-xs font-bold text-stone-700 hover:border-[#B8863B]"
                title="Regenerar Token QR"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmRegenMesa)}
        title={`¿Regenerar el QR de ${confirmRegenMesa?.codigo}?`}
        description="El código QR físico impreso anteriormente dejará de funcionar de inmediato y tendrás que imprimir el nuevo."
        confirmText="Regenerar QR"
        tone="warning"
        loading={regenerando}
        onConfirm={confirmarRegenerarQr}
        onCancel={() => setConfirmRegenMesa(null)}
      />
    </div>
  );
}

/* ============================================================================
   5. GESTIÓN DE PERSONAL, ROLES Y ASIGNACIÓN DE PISOS
   ============================================================================ */
function UsuariosTab({ showToast }) {
  const [usuarios, setUsuarios] = useState([]);
  const [roles, setRoles] = useState([]);
  const [pisos, setPisos] = useState([]);
  const [modalUser, setModalUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [rolFiltro, setRolFiltro] = useState('TODOS');

  const cargar = useCallback(async () => {
    try {
      const [uRes, rRes, pRes] = await Promise.all([
        staffApi.get('/admin/usuarios'),
        staffApi.get('/admin/roles'),
        staffApi.get('/pisos'),
      ]);
      setUsuarios(uRes.data.usuarios || []);
      setRoles(rRes.data.roles || []);
      setPisos(pRes.data.pisos || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (rolFiltro !== 'TODOS' && u.rol !== rolFiltro) return false;
      if (q) {
        const texto = `${u.nombre_completo} ${u.email} ${u.rol}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [usuarios, busqueda, rolFiltro]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold text-stone-900">
          Personal y Asignación de Pisos ({usuariosFiltrados.length})
        </h2>
        <button
          onClick={() => setModalUser({})}
          className="flex items-center gap-1.5 rounded-full bg-[#7C1D24] px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#5C141A]"
        >
          <Plus className="h-4 w-4" /> Nuevo Usuario
        </button>
      </div>

      {/* Buscador y filtro por rol */}
      <div className="grid gap-2.5 rounded-2xl border border-[#E8E1D7] bg-white p-3.5 shadow-2xs sm:grid-cols-12">
        <div className="relative sm:col-span-8">
          <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar empleado por nombre o correo..."
            className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 py-2 pr-8 pl-10 text-xs focus:border-[#7C1D24] focus:bg-white focus:outline-none"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute top-2 right-2.5 text-stone-400 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          value={rolFiltro}
          onChange={(e) => setRolFiltro(e.target.value)}
          className="rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 px-3 py-2 text-xs font-semibold text-stone-700 focus:border-[#7C1D24] focus:bg-white focus:outline-none sm:col-span-4"
        >
          <option value="TODOS">Todos los roles</option>
          {roles.map((r) => (
            <option key={r.id} value={r.nombre}>
              {r.nombre}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableRowsSkeleton rows={5} />
      ) : (
      <div className="overflow-x-auto rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase">
              <th className="p-3">Nombre</th>
              <th className="p-3">Correo</th>
              <th className="p-3">Rol</th>
              <th className="p-3">Pisos Asignados</th>
              <th className="p-3">Estado</th>
              <th className="p-3 text-right">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {usuariosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-stone-400">
                  No encontramos empleados con ese criterio.
                </td>
              </tr>
            ) : (
              usuariosFiltrados.map((u) => (
                <tr key={u.id} className="hover:bg-stone-50/70">
                  <td className="p-3 font-bold text-stone-900">{u.nombre_completo}</td>
                  <td className="p-3 text-stone-600">{u.email}</td>
                  <td className="p-3">
                    <span className="rounded-full bg-[#141210] px-2.5 py-0.5 text-[11px] font-bold text-amber-400">
                      {u.rol}
                    </span>
                  </td>
                  <td className="p-3 text-stone-600">
                    {u.pisos?.length > 0
                      ? u.pisos.map((p) => `Piso ${p.numero}`).join(', ')
                      : 'Todos / N/A'}
                  </td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => setModalUser(u)}
                      className="rounded-lg bg-stone-100 p-1.5 text-stone-700 hover:bg-amber-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      {modalUser && (
        <UsuarioFormModal
          user={modalUser.id ? modalUser : null}
          roles={roles}
          pisos={pisos}
          onClose={() => setModalUser(null)}
          onSaved={() => {
            setModalUser(null);
            showToast('Usuario guardado con contraseña protegida por bcrypt.');
            cargar();
          }}
        />
      )}
    </div>
  );
}

function UsuarioFormModal({ user, roles, pisos, onClose, onSaved }) {
  const esEdicion = Boolean(user?.id);
  const [pisosIds, setPisosIds] = useState((user?.pisos || []).map((p) => p.id));
  const [serverError, setServerError] = useState(null);

  const schema = useMemo(() => crearUsuarioSchema(esEdicion), [esEdicion]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      nombre_completo: user?.nombre_completo || '',
      email: user?.email || '',
      password: '',
      rol_id: user?.rol_id || roles[1]?.id || 1,
      activo: user ? Boolean(user.activo) : true,
    },
  });

  const togglePiso = (id) => {
    setPisosIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      const payload = {
        nombre_completo: values.nombre_completo,
        email: values.email,
        rol_id: Number(values.rol_id),
        pisos_ids: pisosIds,
        activo: values.activo,
      };
      if (values.password) payload.password = values.password;

      if (esEdicion) {
        await staffApi.put(`/admin/usuarios/${user.id}`, payload);
      } else {
        await staffApi.post('/admin/usuarios', { ...payload, password: values.password });
      }
      onSaved();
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
            {esEdicion ? 'Editar Usuario' : 'Nuevo Usuario del Personal'}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5 text-stone-400" />
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">Nombre completo *</label>
          <input
            {...register('nombre_completo')}
            className={`w-full rounded-xl border px-3 py-2 text-xs ${
              errors.nombre_completo ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
            }`}
          />
          <FormError error={errors.nombre_completo} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">Correo electrónico *</label>
          <input
            type="email"
            {...register('email')}
            className={`w-full rounded-xl border px-3 py-2 text-xs ${
              errors.email ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
            }`}
          />
          <FormError error={errors.email} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">
            Contraseña {esEdicion ? '(dejar vacío para mantener actual)' : '* (mín. 6 caracteres)'}
          </label>
          <input
            type="password"
            {...register('password')}
            className={`w-full rounded-xl border px-3 py-2 text-xs ${
              errors.password ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
            }`}
          />
          <FormError error={errors.password} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">Rol *</label>
          <select
            {...register('rol_id')}
            className="w-full rounded-xl border border-[#DFD7CB] px-3 py-2 text-xs font-bold"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre} — {r.descripcion}
              </option>
            ))}
          </select>
          <FormError error={errors.rol_id} />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold">Pisos asignados (para Mozos)</label>
          <div className="flex flex-wrap gap-2">
            {pisos.map((p) => {
              const sel = pisosIds.includes(p.id);
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => togglePiso(p.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    sel ? 'bg-[#171412] text-[#D5AB67]' : 'bg-[#F3EDE3] text-stone-700'
                  }`}
                >
                  Piso {p.numero}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold">
          <input type="checkbox" {...register('activo')} />
          Cuenta activa
        </label>

        {serverError && <p className="text-xs font-bold text-[#7C1D24]">{serverError}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-full bg-[#7C1D24] py-3 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#5C141A]"
        >
          {isSubmitting ? 'Guardando...' : 'Guardar Usuario'}
        </button>
      </form>
    </div>
  );
}
