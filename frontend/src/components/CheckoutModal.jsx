import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  X,
  CreditCard,
  Smartphone,
  Banknote,
  Receipt,
  ShieldCheck,
  Trash2,
  Plus,
  Minus,
  Copy,
  Check,
  AlertTriangle,
  QrCode,
} from 'lucide-react';
import { clienteApi, publicApi, extractErrorMessage } from '../api/client.js';
import { formatSoles, calcularDesgloseIGV, TERMINO_LABEL } from '../utils/format.js';
import FormError from './FormError.jsx';
import { crearCheckoutSchema } from '../validations/schemas.js';

export default function CheckoutModal({
  open,
  onClose,
  cart,
  cartTotal,
  updateCartQty,
  removeFromCart,
  clearCart,
  restaurante,
  mesa,
  platos = [],
  onOrderCreated,
}) {
  const [serverError, setServerError] = useState(null);
  const [numeroCopiado, setNumeroCopiado] = useState(false);
  const [qrBilletera, setQrBilletera] = useState(null);
  const { opGravada, igv, total } = calcularDesgloseIGV(cartTotal);

  const disponibilidadPorId = useMemo(
    () => new Map(platos.map((p) => [p.id, p.disponible !== false])),
    [platos]
  );

  const agotadosEnCarrito = useMemo(
    () => cart.filter((item) => disponibilidadPorId.get(item.plato_id) === false),
    [cart, disponibilidadPorId]
  );

  const schema = useMemo(() => crearCheckoutSchema(total), [total]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    clearErrors,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      nombreClienteMesa: '',
      notasGenerales: '',
      tipoComprobante: 'BOLETA',
      clienteDoc: '',
      clienteNombre: '',
      clienteDireccion: '',
      metodoPago: 'TARJETA',
      codigoOperacion: '',
      ultimos4Tarjeta: '4532',
    },
  });

  const tipoComprobante = watch('tipoComprobante');
  const metodoPago = watch('metodoPago');

  useEffect(() => {
    if (!open || (metodoPago !== 'YAPE' && metodoPago !== 'PLIN')) {
      return undefined;
    }
    let active = true;
    publicApi
      .get(`/pagos/qr-billetera?metodo=${metodoPago}&monto=${total}`)
      .then(({ data }) => {
        if (active) setQrBilletera(data);
      })
      .catch(() => {
        if (active) setQrBilletera(null);
      });
    return () => {
      active = false;
    };
  }, [open, metodoPago, total]);

  if (!open) return null;

  const requiereDniObligatorio = tipoComprobante === 'BOLETA' && total >= 700;
  const numeroBilletera = restaurante?.yapePlinNumber || '987 654 321';

  const copiarNumeroBilletera = async () => {
    try {
      await navigator.clipboard.writeText(numeroBilletera.replace(/\s+/g, ''));
      setNumeroCopiado(true);
      setTimeout(() => setNumeroCopiado(false), 2200);
    } catch {
      // Silencioso si el navegador bloquea portapapeles
    }
  };

  const quitarAgotados = () => {
    agotadosEnCarrito.forEach((item) => removeFromCart(item.key));
  };

  const onSubmit = async (values) => {
    if (agotadosEnCarrito.length > 0) {
      setServerError('Quita los platos agotados de tu pedido antes de continuar con el pago.');
      return;
    }
    setServerError(null);
    try {
      const payload = {
        nombre_cliente_mesa: values.nombreClienteMesa || null,
        notas_generales: values.notasGenerales || null,
        items: cart.map((item) => ({
          plato_id: item.plato_id,
          cantidad: item.cantidad,
          termino_coccion: item.termino_coccion,
          guarnicion: item.guarnicion,
          notas_plato: item.notas_plato,
        })),
        metodo_pago: values.metodoPago,
        codigo_operacion:
          values.metodoPago === 'TARJETA'
            ? `TARJ-****${(values.ultimos4Tarjeta || '4532').slice(-4)}`
            : values.metodoPago === 'YAPE' || values.metodoPago === 'PLIN'
            ? values.codigoOperacion
            : null,
        tipo_comprobante: values.tipoComprobante,
        cliente_doc: values.clienteDoc || '',
        cliente_nombre: values.clienteNombre || '',
        cliente_direccion: values.clienteDireccion || '',
      };

      const { data } = await clienteApi.post('/pedidos/cliente', payload);
      clearCart();
      reset();
      onOrderCreated(data.pedido);
      onClose();
    } catch (err) {
      setServerError(extractErrorMessage(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-800 bg-[#171412] px-6 py-4 text-[#FAF7F2]">
          <div>
            <h2 className="font-display text-2xl font-semibold">Tu Orden y Pago</h2>
            <p className="text-xs text-[#D5AB67]">
              Piso {mesa?.piso_numero} · Mesa {mesa?.mesa_codigo} — Al confirmar pago se envía a
              cocina
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-stone-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5 p-6">
          {/* Alerta automática si algún plato del carrito se agotó en cocina */}
          {agotadosEnCarrito.length > 0 && (
            <div className="rounded-2xl border border-[#E9C6C8] bg-[#FBF2F2] p-4 text-xs text-[#7C1D24]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-extrabold">
                      {agotadosEnCarrito.length === 1
                        ? 'Un plato de tu pedido acaba de agotarse en cocina'
                        : `${agotadosEnCarrito.length} platos de tu pedido se agotaron en cocina`}
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      {agotadosEnCarrito.map((i) => i.nombre).join(', ')}. Retíralo para confirmar
                      tu pago.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={quitarAgotados}
                  className="shrink-0 rounded-full bg-[#7C1D24] px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-[#5C141A]"
                >
                  Quitar agotados
                </button>
              </div>
            </div>
          )}

          {/* Resumen carrito */}
          <div className="space-y-2.5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
              Resumen de platos ({cart.length})
            </h3>
            <div className="divide-y divide-[#F0EAE0] rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2]">
              {cart.map((item) => {
                const estaAgotado = disponibilidadPorId.get(item.plato_id) === false;
                return (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-3 p-3.5 ${
                    estaAgotado ? 'bg-[#FBF2F2]/80' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={`truncate text-sm font-bold ${
                          estaAgotado ? 'text-[#7C1D24] line-through' : 'text-[#171412]'
                        }`}
                      >
                        {item.nombre}
                      </p>
                      {estaAgotado && (
                        <span className="shrink-0 rounded-full bg-[#7C1D24] px-2 py-0.5 text-[9px] font-extrabold uppercase text-white">
                          Agotado
                        </span>
                      )}
                    </div>
                    {(item.termino_coccion || item.guarnicion || item.notas_plato) && (
                      <p className="text-xs text-stone-500">
                        {[
                          item.termino_coccion && `Término: ${TERMINO_LABEL[item.termino_coccion]}`,
                          item.guarnicion,
                          item.notas_plato,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    <p className="tabular-nums text-xs font-extrabold text-[#7C1D24]">
                      {formatSoles(item.precio * item.cantidad)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.key, -1)}
                      className="rounded-full border border-[#DFD7CB] bg-white p-1.5 text-stone-700 hover:border-[#7C1D24]"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="tabular-nums w-6 text-center text-xs font-extrabold">
                      {item.cantidad}
                    </span>
                    <button
                      type="button"
                      disabled={estaAgotado}
                      onClick={() => updateCartQty(item.key, 1)}
                      className="rounded-full border border-[#DFD7CB] bg-white p-1.5 text-stone-700 hover:border-[#7C1D24] disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.key)}
                      className="ml-1 rounded-lg p-1.5 text-stone-400 hover:bg-[#FBF2F2] hover:text-[#7C1D24]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                Tu nombre (opcional)
              </label>
              <input
                type="text"
                {...register('nombreClienteMesa')}
                placeholder="Ej. Giampier"
                className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 px-3 py-2 text-sm focus:border-[#7C1D24] focus:bg-white focus:outline-none"
              />
              <FormError error={errors.nombreClienteMesa} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">
                Nota general para cocina
              </label>
              <input
                type="text"
                {...register('notasGenerales')}
                placeholder="Ej. Traer bebidas primero"
                className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/60 px-3 py-2 text-sm focus:border-[#7C1D24] focus:bg-white focus:outline-none"
              />
              <FormError error={errors.notasGenerales} />
            </div>
          </div>

          {/* Comprobante (Boleta / Factura) */}
          <div className="space-y-3 rounded-2xl border border-[#E8E1D7] p-4">
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-stone-600">
              <Receipt className="h-4 w-4 text-[#B8863B]" />
              Comprobante de Pago (IGV 18% incluido)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['BOLETA', 'FACTURA'].map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => {
                    setValue('tipoComprobante', tipo);
                    clearErrors(['clienteDoc', 'clienteNombre', 'clienteDireccion']);
                    setServerError(null);
                  }}
                  className={`rounded-xl border py-2.5 text-xs font-extrabold uppercase tracking-wider transition ${
                    tipoComprobante === tipo
                      ? 'border-[#171412] bg-[#171412] text-[#D5AB67]'
                      : 'border-[#E8E1D7] bg-[#FAF7F2] text-stone-600 hover:border-[#B8863B]'
                  }`}
                >
                  {tipo === 'BOLETA' ? 'Boleta (B001)' : 'Factura (F001)'}
                </button>
              ))}
            </div>

            {tipoComprobante === 'BOLETA' ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-600">
                    DNI {requiereDniObligatorio ? '(Obligatorio ≥ S/ 700)' : '(Opcional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    {...register('clienteDoc')}
                    placeholder="8 dígitos"
                    className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                      errors.clienteDoc
                        ? 'border-[#7C1D24]'
                        : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                    }`}
                  />
                  <FormError error={errors.clienteDoc} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-600">
                    Nombre completo {requiereDniObligatorio ? '(Obligatorio)' : '(Opcional)'}
                  </label>
                  <input
                    type="text"
                    {...register('clienteNombre')}
                    placeholder="Clientes Varios"
                    className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                      errors.clienteNombre
                        ? 'border-[#7C1D24]'
                        : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                    }`}
                  />
                  <FormError error={errors.clienteNombre} />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-600">
                      RUC (11 dígitos) *
                    </label>
                    <input
                      type="text"
                      maxLength={11}
                      {...register('clienteDoc')}
                      placeholder="20XXXXXXXXX"
                      className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                        errors.clienteDoc
                          ? 'border-[#7C1D24]'
                          : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                      }`}
                    />
                    <FormError error={errors.clienteDoc} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-600">
                      Razón Social *
                    </label>
                    <input
                      type="text"
                      {...register('clienteNombre')}
                      placeholder="Empresa S.A.C."
                      className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                        errors.clienteNombre
                          ? 'border-[#7C1D24]'
                          : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                      }`}
                    />
                    <FormError error={errors.clienteNombre} />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-600">
                    Dirección Fiscal *
                  </label>
                  <input
                    type="text"
                    {...register('clienteDireccion')}
                    placeholder="Av. Ejemplo 123, Lima"
                    className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                      errors.clienteDireccion
                        ? 'border-[#7C1D24]'
                        : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                    }`}
                  />
                  <FormError error={errors.clienteDireccion} />
                </div>
              </div>
            )}
          </div>

          {/* Método de Pago */}
          <div className="space-y-3 rounded-2xl border border-[#E8E1D7] p-4">
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-stone-600">
              <ShieldCheck className="h-4 w-4 text-[#1E6B52]" />
              Método de Pago (Prepago)
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { id: 'TARJETA', label: 'Tarjeta', sub: 'Inmediato', icon: CreditCard },
                { id: 'YAPE', label: 'Yape', sub: 'Valida Caja', icon: Smartphone },
                { id: 'PLIN', label: 'Plin', sub: 'Valida Caja', icon: Smartphone },
                { id: 'EFECTIVO', label: 'Efectivo', sub: 'Mozo / Caja', icon: Banknote },
              ].map((m) => {
                const Icon = m.icon;
                const active = metodoPago === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setValue('metodoPago', m.id);
                      clearErrors(['codigoOperacion', 'ultimos4Tarjeta']);
                    }}
                    className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                      active
                        ? 'border-[#7C1D24] bg-[#FBF2F2] text-[#7C1D24] ring-1 ring-[#7C1D24]'
                        : 'border-[#E8E1D7] bg-white text-stone-700 hover:border-[#B8863B]'
                    }`}
                  >
                    <Icon className="mb-1 h-4 w-4" />
                    <span className="text-xs font-bold">{m.label}</span>
                    <span className="text-[10px] text-stone-500">{m.sub}</span>
                  </button>
                );
              })}
            </div>

            {metodoPago === 'TARJETA' && (
              <div className="rounded-xl border border-[#BFE2D5] bg-[#ECF6F2] p-3 text-xs text-[#1E6B52]">
                <p className="font-bold">Pasarela de Tarjeta (Aprobación Inmediata)</p>
                <p className="mt-0.5 opacity-90">
                  Emite tu comprobante al instante y envía tu orden directo a Cocina.
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-stone-600">Últimos 4 dígitos:</span>
                  <input
                    type="text"
                    maxLength={4}
                    {...register('ultimos4Tarjeta')}
                    className="w-20 rounded-lg border border-[#BFE2D5] bg-white px-2 py-1 text-center font-mono font-bold text-[#171412]"
                  />
                </div>
                <FormError error={errors.ultimos4Tarjeta} />
              </div>
            )}

            {(metodoPago === 'YAPE' || metodoPago === 'PLIN') && (
              <div
                className={`space-y-3 rounded-2xl border p-3.5 text-xs ${
                  metodoPago === 'PLIN'
                    ? 'border-[#B9E2E2] bg-[#EFFAFA] text-[#0F5C5C]'
                    : 'border-[#DEC9E6] bg-[#F7EFFA] text-[#4C1E59]'
                }`}
              >
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                  {/* QR de pago Yape / Plin */}
                  <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-black/10 bg-white p-1.5 shadow-2xs">
                    {qrBilletera?.qr_data_url ? (
                      <img
                        src={qrBilletera.qr_data_url}
                        alt={`QR ${metodoPago}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-stone-400">
                        <QrCode className="h-8 w-8 animate-pulse" />
                        <span className="text-[10px]">QR {metodoPago}</span>
                      </div>
                    )}
                  </div>

                  <div className="w-full min-w-0 flex-1 space-y-2">
                    <p className="font-bold">
                      Transfiere <span className="tabular-nums">{formatSoles(total)}</span> por{' '}
                      {metodoPago} escaneando el QR o al número:
                    </p>
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/10">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-extrabold">{numeroBilletera}</p>
                        <p className="truncate font-sans text-[11px] font-semibold text-stone-500">
                          {restaurante?.yapePlinOwner || 'EL BUEN SABOR S.A.C.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={copiarNumeroBilletera}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
                          numeroCopiado
                            ? 'bg-[#1E6B52] text-white'
                            : metodoPago === 'PLIN'
                            ? 'bg-[#0F5C5C] text-white hover:bg-[#0B4646]'
                            : 'bg-[#6B2D7B] text-white hover:bg-[#521F60]'
                        }`}
                      >
                        {numeroCopiado ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">
                    Código de operación {metodoPago} *
                  </label>
                  <input
                    type="text"
                    {...register('codigoOperacion')}
                    placeholder="Ej. 0482917"
                    className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-semibold text-[#171412] focus:outline-none ${
                      errors.codigoOperacion
                        ? 'border-[#7C1D24]'
                        : metodoPago === 'PLIN'
                        ? 'border-[#B9E2E2] focus:border-[#0F5C5C]'
                        : 'border-[#DEC9E6] focus:border-[#6B2D7B]'
                    }`}
                  />
                  <FormError error={errors.codigoOperacion} />
                </div>
              </div>
            )}

            {metodoPago === 'EFECTIVO' && (
              <div className="rounded-xl border border-[#E6CFA3] bg-[#FBF4E6] p-3 text-xs text-[#7D5214]">
                <p className="font-bold">Pago en Efectivo / POS en Mesa</p>
                <p className="mt-0.5">
                  Avisaremos al mozo del <strong>Piso {mesa?.piso_numero}</strong> para cobrar{' '}
                  <strong>{formatSoles(total)}</strong> en tu mesa{' '}
                  <strong>{mesa?.mesa_codigo}</strong> y despachar tu pedido a Cocina.
                </p>
              </div>
            )}
          </div>

          {/* Desglose IGV */}
          <div className="tabular-nums space-y-1.5 rounded-2xl bg-[#171412] p-4 text-sm text-stone-300">
            <div className="flex justify-between text-xs text-stone-400">
              <span>Op. Gravada (Subtotal)</span>
              <span>{formatSoles(opGravada)}</span>
            </div>
            <div className="flex justify-between text-xs text-stone-400">
              <span>IGV (18% incluido)</span>
              <span>{formatSoles(igv)}</span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2.5 text-lg font-extrabold text-[#D5AB67]">
              <span>Total a Pagar</span>
              <span>{formatSoles(total)}</span>
            </div>
          </div>

          {serverError && (
            <div className="rounded-xl border border-[#E9C6C8] bg-[#FBF2F2] p-3 text-xs font-semibold text-[#7C1D24]">
              {serverError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || cart.length === 0 || agotadosEnCarrito.length > 0}
            className="w-full rounded-full bg-[#7C1D24] py-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-[#5C141A] disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            {agotadosEnCarrito.length > 0
              ? 'Quita los platos agotados para continuar'
              : isSubmitting
              ? 'Procesando orden...'
              : metodoPago === 'TARJETA'
              ? `Pagar ${formatSoles(total)} y Enviar a Cocina`
              : metodoPago === 'EFECTIVO'
              ? `Confirmar Orden (${formatSoles(total)}) · Solicitar Cobro`
              : `Enviar ${metodoPago} (${formatSoles(total)}) a Validación`}
          </button>
        </form>
      </div>
    </div>
  );
}
