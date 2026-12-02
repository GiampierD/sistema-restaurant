import { useEffect, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Receipt,
  CheckCircle2,
  XCircle,
  Smartphone,
  Banknote,
  Search,
  LockOpen,
  Lock,
  Printer,
  RefreshCw,
} from 'lucide-react';
import StaffLayout from '../../layouts/StaffLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { staffApi, extractErrorMessage } from '../../api/client.js';
import {
  formatSoles,
  formatFechaHora,
  formatHora,
  METODO_PAGO_LABEL,
} from '../../utils/format.js';
import TicketComprobanteModal from '../../components/TicketComprobanteModal.jsx';
import FormError from '../../components/FormError.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import { abrirTurnoCajaSchema, cerrarTurnoCajaSchema } from '../../validations/schemas.js';

export default function CajaPage() {
  const { token } = useAuth();
  const { socket, connected } = useSocket(token);

  const [tab, setTab] = useState('pendientes'); // 'pendientes' | 'comprobantes'
  const [turnoData, setTurnoData] = useState({ turno: null, resumen: null });
  const [pendientes, setPendientes] = useState([]);
  const [comprobantes, setComprobantes] = useState([]);
  const [filtroTipoComp, setFiltroTipoComp] = useState('');
  const [busquedaComp, setBusquedaComp] = useState('');

  const [cerrarModalOpen, setCerrarModalOpen] = useState(false);
  const [efectivoInputs, setEfectivoInputs] = useState({});
  const [comprobanteModalId, setComprobanteModalId] = useState(null);
  const [confirmCancelarPedido, setConfirmCancelarPedido] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  const abrirForm = useForm({
    resolver: zodResolver(abrirTurnoCajaSchema),
    mode: 'onTouched',
    defaultValues: { monto_inicial: 200 },
  });

  const cerrarForm = useForm({
    resolver: zodResolver(cerrarTurnoCajaSchema),
    mode: 'onTouched',
    defaultValues: { monto_final_real: 0 },
  });

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 5000);
  }, []);

  const cargarTodo = useCallback(async () => {
    const [tRes, pRes] = await Promise.all([
      staffApi.get('/pagos/turno-actual'),
      staffApi.get('/pagos/pendientes'),
    ]);
    setTurnoData({ turno: tRes.data.turno, resumen: tRes.data.resumen });
    setPendientes(pRes.data.pedidos || []);
  }, []);

  const cargarComprobantes = useCallback(async () => {
    const params = new URLSearchParams();
    if (filtroTipoComp) params.set('tipo', filtroTipoComp);
    if (busquedaComp.trim()) params.set('q', busquedaComp.trim());
    const { data } = await staffApi.get(`/pagos/comprobantes?${params.toString()}`);
    setComprobantes(data.comprobantes || []);
  }, [filtroTipoComp, busquedaComp]);

  useEffect(() => {
    cargarTodo();
    cargarComprobantes();
  }, [cargarTodo, cargarComprobantes]);

  useEffect(() => {
    if (!socket) return;
    const onYape = (ped) => {
      showToast(
        `📱 Nuevo ${ped.metodo_pago} por validar: ${ped.mesa_codigo} (${formatSoles(ped.total)})`
      );
      cargarTodo();
    };
    const onPendiente = (ped) => {
      showToast(`💵 Nuevo pedido pendiente de pago: ${ped.mesa_codigo} (${formatSoles(ped.total)})`);
      cargarTodo();
    };
    const onRefresh = () => {
      cargarTodo();
      cargarComprobantes();
    };

    socket.on('pedido:por_validar_pago', onYape);
    socket.on('pedido:pendiente_pago', onPendiente);
    socket.on('pago:confirmado', onRefresh);
    socket.on('pedido:cancelado', onRefresh);
    return () => {
      socket.off('pedido:por_validar_pago', onYape);
      socket.off('pedido:pendiente_pago', onPendiente);
      socket.off('pago:confirmado', onRefresh);
      socket.off('pedido:cancelado', onRefresh);
    };
  }, [socket, cargarTodo, cargarComprobantes, showToast]);

  const onAbrirTurno = async ({ monto_inicial }) => {
    try {
      await staffApi.post('/pagos/turno/abrir', { monto_inicial });
      showToast('✅ Turno de caja abierto correctamente.');
      cargarTodo();
    } catch (err) {
      showToast(extractErrorMessage(err));
    }
  };

  const onCerrarTurno = async ({ monto_final_real }) => {
    try {
      const { data } = await staffApi.post('/pagos/turno/cerrar', {
        monto_final_real,
      });
      const diff = Number(data.turno.monto_final_real) - Number(data.turno.monto_final_esperado);
      showToast(
        `Turno cerrado. Esperado: ${formatSoles(data.turno.monto_final_esperado)} | Real: ${formatSoles(
          data.turno.monto_final_real
        )} (Dif: ${formatSoles(diff)})`
      );
      setCerrarModalOpen(false);
      cerrarForm.reset();
      cargarTodo();
    } catch (err) {
      showToast(extractErrorMessage(err));
    }
  };

  const confirmarPago = async (pedido) => {
    setBusyId(pedido.id);
    try {
      const recibido =
        pedido.metodo_pago === 'EFECTIVO' && efectivoInputs[pedido.id]
          ? Number(efectivoInputs[pedido.id])
          : Number(pedido.total);

      const { data } = await staffApi.post(`/pagos/confirmar/${pedido.id}`, {
        monto_recibido: recibido,
      });
      showToast(data.mensaje);
      if (data.pedido?.comprobante_id) {
        setComprobanteModalId(data.pedido.comprobante_id);
      }
      cargarTodo();
      cargarComprobantes();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const cancelarPedido = (pedido) => {
    setConfirmCancelarPedido(pedido);
  };

  const confirmarCancelarPedido = async () => {
    if (!confirmCancelarPedido) return;
    const pedido = confirmCancelarPedido;
    setBusyId(`cancel-${pedido.id}`);
    try {
      await staffApi.patch(`/pedidos/${pedido.id}/cancelar`);
      showToast(`Pedido ${pedido.codigo} anulado.`);
      setConfirmCancelarPedido(null);
      cargarTodo();
    } catch (err) {
      showToast(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const porValidar = pendientes.filter((p) => p.estado === 'POR_VALIDAR_PAGO');
  const porCobrar = pendientes.filter((p) => p.estado === 'PENDIENTE_PAGO');

  return (
    <StaffLayout
      title="Caja & Facturación (Boletas / Facturas)"
      subtitle="Validación prepago, emisión con IGV 18% y arqueo de turno"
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

      {/* Bloque de Turno de Caja */}
      <section className="mb-6 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
        {!turnoData.turno ? (
          <form
            onSubmit={abrirForm.handleSubmit(onAbrirTurno)}
            noValidate
            className="flex flex-wrap items-end justify-between gap-4"
          >
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF4E6] px-3 py-1 text-[11px] font-bold text-[#9A6518] ring-1 ring-[#E6CFA3]">
                <Lock className="h-3.5 w-3.5" /> Caja Cerrada
              </span>
              <h2 className="font-display mt-2 text-2xl font-semibold text-[#171412]">
                Abre tu turno de caja para registrar ingresos
              </h2>
            </div>
            <div className="flex items-start gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Fondo inicial (S/)
                </label>
                <input
                  type="number"
                  step="0.50"
                  {...abrirForm.register('monto_inicial')}
                  className={`tabular-nums w-32 rounded-xl border bg-[#FAF7F2] px-3 py-2 text-sm font-bold ${
                    abrirForm.formState.errors.monto_inicial ? 'border-[#7C1D24]' : 'border-[#DFD7CB]'
                  }`}
                />
                <FormError error={abrirForm.formState.errors.monto_inicial} />
              </div>
              <button
                type="submit"
                disabled={abrirForm.formState.isSubmitting}
                className="mt-5 flex items-center gap-1.5 rounded-full bg-[#1E6B52] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-[#16533F]"
              >
                <LockOpen className="h-4 w-4" />
                {abrirForm.formState.isSubmitting ? 'Abriendo...' : 'Abrir Turno'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECF6F2] px-3 py-1 text-[11px] font-extrabold text-[#1E6B52] ring-1 ring-[#BFE2D5]">
                  <LockOpen className="h-3.5 w-3.5" /> Turno Abierto · {turnoData.turno.cajero_nombre}
                </span>
                <p className="mt-1.5 text-xs text-stone-500">
                  Apertura: {formatFechaHora(turnoData.turno.abierto_en)} · Fondo inicial:{' '}
                  <strong className="tabular-nums text-[#171412]">
                    {formatSoles(turnoData.turno.monto_inicial)}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => {
                  cerrarForm.reset({
                    monto_final_real: turnoData.resumen?.efectivo_esperado_en_caja || 0,
                  });
                  setCerrarModalOpen(true);
                }}
                className="rounded-full bg-[#171412] px-5 py-2 text-xs font-bold text-[#D5AB67] transition hover:bg-[#241F1C]"
              >
                Cerrar Turno / Arqueo
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E8E1D7] bg-[#FAF7F2] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Total Cobrado en Turno
                </p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-[#171412]">
                  {formatSoles(turnoData.resumen?.total_cobrado)}
                </p>
              </div>
              <div className="rounded-xl border border-[#BFE2D5] bg-[#ECF6F2] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E6B52]">
                  Efectivo Esperado
                </p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-[#1E6B52]">
                  {formatSoles(turnoData.resumen?.efectivo_esperado_en_caja)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E8E1D7] bg-[#FAF7F2] p-3.5 sm:col-span-2">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Desglose por Método de Pago
                </p>
                <div className="flex flex-wrap gap-2">
                  {(turnoData.resumen?.por_metodo || []).length === 0 ? (
                    <span className="text-xs text-stone-400">Sin cobros en este turno aún</span>
                  ) : (
                    turnoData.resumen.por_metodo.map((m) => (
                      <span
                        key={m.metodo_pago}
                        className="tabular-nums rounded-full border border-[#E8E1D7] bg-white px-3 py-1 text-xs font-bold text-[#171412]"
                      >
                        {m.metodo_pago}: {formatSoles(m.total)} ({m.cantidad})
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Tabs principales */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full border border-[#E8E1D7] bg-white p-1 shadow-2xs">
          <button
            onClick={() => setTab('pendientes')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === 'pendientes' ? 'bg-[#171412] text-[#D5AB67]' : 'text-stone-600 hover:text-[#171412]'
            }`}
          >
            Pagos por Confirmar ({pendientes.length})
          </button>
          <button
            onClick={() => {
              setTab('comprobantes');
              cargarComprobantes();
            }}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === 'comprobantes'
                ? 'bg-[#171412] text-[#D5AB67]'
                : 'text-stone-600 hover:text-[#171412]'
            }`}
          >
            Boletas y Facturas ({comprobantes.length})
          </button>
        </div>

        <button
          onClick={() => {
            cargarTodo();
            cargarComprobantes();
          }}
          className="flex items-center gap-1.5 rounded-full border border-[#E8E1D7] bg-white px-4 py-2 text-xs font-bold text-stone-700 hover:border-[#B8863B]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Actualizar
        </button>
      </div>

      {tab === 'pendientes' ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* YAPE / PLIN POR VALIDAR */}
          <div className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
            <h3 className="flex items-center gap-2 border-b border-[#F3EDE3] pb-3 text-xs font-extrabold uppercase tracking-wider text-[#5B236A]">
              <Smartphone className="h-4 w-4 text-[#6B2D7B]" />
              Yape / Plin por Validar ({porValidar.length})
            </h3>
            {porValidar.length === 0 ? (
              <p className="py-10 text-center text-xs text-stone-400">
                No hay operaciones Yape/Plin pendientes
              </p>
            ) : (
              porValidar.map((p) => (
                <div
                  key={p.id}
                  className="space-y-3 rounded-2xl border border-[#DEC9E6] bg-[#F7EFFA]/60 p-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="rounded-lg bg-[#171412] px-2.5 py-0.5 text-xs font-extrabold text-[#D5AB67]">
                        Piso {p.piso_numero} · {p.mesa_codigo}
                      </span>
                      <p className="mt-1 font-mono text-xs font-bold text-stone-600">
                        {p.codigo} · {formatHora(p.created_at)}
                      </p>
                    </div>
                    <p className="tabular-nums text-xl font-extrabold text-[#5B236A]">
                      {formatSoles(p.total)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#DEC9E6] bg-white p-3 text-xs">
                    <p>
                      Método: <strong>{p.metodo_pago}</strong> · Código Op:{' '}
                      <span className="rounded bg-[#F7EFFA] px-2 py-0.5 font-mono font-extrabold text-[#5B236A]">
                        {p.codigo_operacion}
                      </span>
                    </p>
                    <p className="mt-1 text-stone-600">
                      Comprobante: <strong>{p.tipo_comprobante_solicitado}</strong> ·{' '}
                      {p.cliente_nombre} ({p.cliente_num_doc})
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      disabled={busyId === p.id}
                      onClick={() => confirmarPago(p)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1E6B52] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#16533F]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Validar Pago y Enviar a Cocina
                    </button>
                    <button
                      disabled={busyId === `cancel-${p.id}`}
                      onClick={() => cancelarPedido(p)}
                      className="flex items-center gap-1 rounded-full border border-[#E9C6C8] bg-white px-3.5 py-2 text-xs font-bold text-[#7C1D24] hover:bg-[#FBF2F2]"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* EFECTIVO / POS PENDIENTES */}
          <div className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
            <h3 className="flex items-center gap-2 border-b border-[#F3EDE3] pb-3 text-xs font-extrabold uppercase tracking-wider text-[#8A5A14]">
              <Banknote className="h-4 w-4 text-[#B8863B]" />
              Efectivo / POS Pendientes ({porCobrar.length})
            </h3>
            {porCobrar.length === 0 ? (
              <p className="py-10 text-center text-xs text-stone-400">
                No hay pedidos en efectivo pendientes
              </p>
            ) : (
              porCobrar.map((p) => {
                const recibido = efectivoInputs[p.id] ?? String(p.total);
                const vuelto = Math.max(0, Number(recibido || 0) - Number(p.total));
                return (
                  <div
                    key={p.id}
                    className="space-y-3 rounded-2xl border border-[#E6CFA3] bg-[#FBF4E6]/60 p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="rounded-lg bg-[#171412] px-2.5 py-0.5 text-xs font-extrabold text-[#D5AB67]">
                          Piso {p.piso_numero} · {p.mesa_codigo}
                        </span>
                        <p className="mt-1 font-mono text-xs font-bold text-stone-600">
                          {p.codigo} · {METODO_PAGO_LABEL[p.metodo_pago]}
                        </p>
                      </div>
                      <p className="tabular-nums text-xl font-extrabold text-[#7C1D24]">
                        {formatSoles(p.total)}
                      </p>
                    </div>

                    <p className="text-xs text-stone-600">
                      Comprobante: <strong>{p.tipo_comprobante_solicitado}</strong> ·{' '}
                      {p.cliente_nombre} ({p.cliente_num_doc})
                    </p>

                    {p.metodo_pago === 'EFECTIVO' && (
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="text-xs font-bold text-stone-700">Recibido (S/):</label>
                        <input
                          type="number"
                          step="0.50"
                          value={recibido}
                          onChange={(e) =>
                            setEfectivoInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="tabular-nums w-28 rounded-xl border border-[#DFD7CB] bg-white px-2.5 py-1.5 text-xs font-bold"
                        />
                        <span className="tabular-nums text-xs font-bold text-[#1E6B52]">
                          Vuelto: {formatSoles(vuelto)}
                        </span>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        disabled={busyId === p.id}
                        onClick={() => confirmarPago(p)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1E6B52] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#16533F]"
                      >
                        <Receipt className="h-4 w-4" />
                        Cobrar, Emitir {p.tipo_comprobante_solicitado} y Enviar a Cocina
                      </button>
                      <button
                        disabled={busyId === `cancel-${p.id}`}
                        onClick={() => cancelarPedido(p)}
                        className="flex items-center gap-1 rounded-full border border-[#E9C6C8] bg-white px-3.5 py-2 text-xs font-bold text-[#7C1D24] hover:bg-[#FBF2F2]"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* HISTORIAL DE COMPROBANTES */
        <div className="space-y-4 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-stone-400" />
              <input
                type="text"
                value={busquedaComp}
                onChange={(e) => setBusquedaComp(e.target.value)}
                placeholder="Buscar por B001/F001, DNI, RUC, cliente o código de pedido..."
                className="w-full rounded-full border border-[#DFD7CB] bg-[#FAF7F2]/60 py-2 pr-4 pl-10 text-xs focus:border-[#7C1D24] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={filtroTipoComp}
              onChange={(e) => setFiltroTipoComp(e.target.value)}
              className="rounded-full border border-[#DFD7CB] bg-white px-4 py-2 text-xs font-bold"
            >
              <option value="">Todos (Boletas + Facturas)</option>
              <option value="BOLETA">Solo Boletas (B001)</option>
              <option value="FACTURA">Solo Facturas (F001)</option>
            </select>
            <button
              onClick={cargarComprobantes}
              className="rounded-full bg-[#171412] px-5 py-2 text-xs font-bold text-[#D5AB67]"
            >
              Buscar
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8E1D7] text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  <th className="py-2.5 pr-3">Comprobante</th>
                  <th className="py-2.5 pr-3">Fecha</th>
                  <th className="py-2.5 pr-3">Mesa</th>
                  <th className="py-2.5 pr-3">Cliente / Doc</th>
                  <th className="py-2.5 pr-3">Método</th>
                  <th className="py-2.5 pr-3 text-right">Op. Grav.</th>
                  <th className="py-2.5 pr-3 text-right">IGV 18%</th>
                  <th className="py-2.5 pr-3 text-right">Total</th>
                  <th className="py-2.5 text-right">Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EDE3]">
                {comprobantes.map((c) => (
                  <tr key={c.comprobante_id} className="hover:bg-[#FAF7F2]">
                    <td className="py-3 pr-3 font-mono font-extrabold text-[#171412]">
                      <span
                        className={`mr-1.5 rounded-full px-2 py-0.5 font-sans text-[10px] font-bold ${
                          c.tipo_comprobante === 'FACTURA'
                            ? 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200'
                            : 'bg-[#F6ECDA] text-[#9A6E2D] ring-1 ring-[#E6CFA3]'
                        }`}
                      >
                        {c.tipo_comprobante}
                      </span>
                      {c.numero_completo}
                    </td>
                    <td className="tabular-nums py-3 pr-3 text-stone-500">
                      {formatFechaHora(c.emitido_en)}
                    </td>
                    <td className="py-3 pr-3 font-semibold">
                      P{c.piso_numero} · {c.mesa_codigo}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-[#171412]">{c.cliente_nombre}</p>
                      <p className="text-[10px] text-stone-500">
                        {c.cliente_tipo_doc}: {c.cliente_num_doc}
                      </p>
                    </td>
                    <td className="py-3 pr-3 font-semibold">{c.metodo_pago}</td>
                    <td className="tabular-nums py-3 pr-3 text-right">{formatSoles(c.op_gravada)}</td>
                    <td className="tabular-nums py-3 pr-3 text-right">{formatSoles(c.igv)}</td>
                    <td className="tabular-nums py-3 pr-3 text-right font-extrabold text-[#7C1D24]">
                      {formatSoles(c.total)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => setComprobanteModalId(c.comprobante_id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#171412] px-3 py-1.5 text-[11px] font-bold text-[#D5AB67] hover:bg-[#241F1C]"
                      >
                        <Printer className="h-3.5 w-3.5" /> Ver
                      </button>
                    </td>
                  </tr>
                ))}
                {comprobantes.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-stone-400">
                      No se encontraron comprobantes emitidos aún.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Cierre / Arqueo de Caja */}
      {cerrarModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={cerrarForm.handleSubmit(onCerrarTurno)}
            noValidate
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[#E8E1D7] bg-white p-6 shadow-2xl"
          >
            <h3 className="font-display text-2xl font-semibold text-[#171412]">
              Arqueo y Cierre de Caja
            </h3>
            <p className="text-xs text-stone-600">
              Efectivo esperado en caja (fondo inicial + ventas efectivo):{' '}
              <strong className="tabular-nums text-[#1E6B52]">
                {formatSoles(turnoData.resumen?.efectivo_esperado_en_caja)}
              </strong>
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                Efectivo real contado (S/) *
              </label>
              <input
                type="number"
                step="0.10"
                {...cerrarForm.register('monto_final_real')}
                className={`tabular-nums w-full rounded-xl border px-3 py-2.5 text-sm font-bold ${
                  cerrarForm.formState.errors.monto_final_real
                    ? 'border-[#7C1D24]'
                    : 'border-[#DFD7CB]'
                }`}
              />
              <FormError error={cerrarForm.formState.errors.monto_final_real} />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCerrarModalOpen(false)}
                className="flex-1 rounded-full border border-[#DFD7CB] py-2.5 text-xs font-bold text-stone-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cerrarForm.formState.isSubmitting}
                className="flex-1 rounded-full bg-[#7C1D24] py-2.5 text-xs font-extrabold text-white hover:bg-[#5C141A]"
              >
                {cerrarForm.formState.isSubmitting ? 'Cerrando...' : 'Confirmar Cierre'}
              </button>
            </div>
          </form>
        </div>
      )}

      {comprobanteModalId && (
        <TicketComprobanteModal
          comprobanteId={comprobanteModalId}
          mode="staff"
          onClose={() => setComprobanteModalId(null)}
        />
      )}

      <ConfirmModal
        open={Boolean(confirmCancelarPedido)}
        title={`¿Anular pedido ${confirmCancelarPedido?.codigo}?`}
        description={`Se cancelará el pedido impago de la mesa ${confirmCancelarPedido?.mesa_codigo} y no ingresará a Cocina.`}
        confirmText="Sí, anular pedido"
        tone="danger"
        loading={busyId === `cancel-${confirmCancelarPedido?.id}`}
        onConfirm={confirmarCancelarPedido}
        onCancel={() => setConfirmCancelarPedido(null)}
      />
    </StaffLayout>
  );
}
