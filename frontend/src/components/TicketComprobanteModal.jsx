import { useEffect, useState } from 'react';
import { X, Printer, CheckCircle2, FileText, MessageCircle, Copy, Check } from 'lucide-react';
import { clienteApi, staffApi, extractErrorMessage } from '../api/client.js';
import { formatSoles, formatFechaHora, METODO_PAGO_LABEL } from '../utils/format.js';
import {
  buildMensajeComprobanteWhatsApp,
  buildWhatsAppUrl,
  normalizarTelefonoWhatsApp,
} from '../utils/whatsapp.js';
import { BrandEmblem } from './BrandMark.jsx';
import { TicketSkeleton } from './Skeletons.jsx';

export default function TicketComprobanteModal({
  comprobanteId,
  initialComprobante = null,
  mode = 'cliente',
  onClose,
}) {
  const [comp, setComp] = useState(initialComprobante);
  const [loading, setLoading] = useState(!initialComprobante?.items);
  const [error, setError] = useState(null);
  const [telefonoWa, setTelefonoWa] = useState('');
  const [copiadoTexto, setCopiadoTexto] = useState(false);

  useEffect(() => {
    if (!comprobanteId) return;
    let active = true;
    const api = mode === 'staff' ? staffApi : clienteApi;
    setLoading(true);
    setError(null);
    api
      .get(`/pagos/comprobantes/${comprobanteId}`)
      .then(({ data }) => {
        if (active) setComp(data.comprobante);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [comprobanteId, mode]);

  if (!comprobanteId && !initialComprobante) return null;

  const rest = comp?.restaurante || {
    name: 'EL BUEN SABOR S.A.C.',
    ruc: '20601234567',
    address: 'Av. Gastronomía Peruana 450, Lima - Perú',
    phone: '(01) 456-7890',
  };

  const handleEnviarWhatsApp = () => {
    if (!comp) return;
    const texto = buildMensajeComprobanteWhatsApp(comp, rest);
    const url = buildWhatsAppUrl(texto, mode === 'staff' ? telefonoWa : '');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopiarComprobante = async () => {
    if (!comp) return;
    try {
      await navigator.clipboard.writeText(buildMensajeComprobanteWhatsApp(comp, rest));
      setCopiadoTexto(true);
      setTimeout(() => setCopiadoTexto(false), 2200);
    } catch {
      // Fallback silencioso si el navegador bloquea portapapeles
    }
  };

  const telefonoValido = !telefonoWa.trim() || Boolean(normalizarTelefonoWhatsApp(telefonoWa));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-2xl">
        {/* Barra superior no imprimible */}
        <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-stone-800 bg-[#171412] px-5 py-3.5 text-[#FAF7F2]">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#D5AB67]" />
            <span className="text-sm font-bold">Comprobante Electrónico</span>
          </div>
          <div className="flex items-center gap-2">
            {comp && (
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-full bg-[#B8863B] px-3.5 py-1.5 text-xs font-extrabold text-[#171412] transition hover:bg-[#D5AB67]"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir / PDF
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar comprobante"
              className="rounded-full p-1 text-stone-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Barra de envío por WhatsApp (no imprimible) */}
        {comp && !loading && !error && (
          <div className="no-print border-b border-[#E8E1D7] bg-[#FAF7F2] px-5 py-3.5">
            {mode === 'staff' ? (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Enviar {comp.tipo_comprobante === 'FACTURA' ? 'Factura' : 'Boleta'} al WhatsApp del cliente
                </p>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={telefonoWa}
                    onChange={(e) => setTelefonoWa(e.target.value)}
                    placeholder="Celular Ej. 987 654 321 (opcional)"
                    className={`flex-1 rounded-xl border bg-white px-3 py-2 text-xs focus:outline-none ${
                      telefonoValido
                        ? 'border-[#DFD7CB] focus:border-[#1E6B52]'
                        : 'border-[#7C1D24]'
                    }`}
                  />
                  <button
                    type="button"
                    disabled={!telefonoValido}
                    onClick={handleEnviarWhatsApp}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1E8E4E] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#17743E] disabled:bg-stone-300"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </button>
                </div>
                {!telefonoValido && (
                  <p className="text-[11px] font-semibold text-[#7C1D24]">
                    Ingresa un celular peruano de 9 dígitos (empieza con 9) o déjalo vacío para elegir contacto.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleEnviarWhatsApp}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1E8E4E] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#17743E]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar comprobante por WhatsApp
                </button>
                <button
                  type="button"
                  onClick={handleCopiarComprobante}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD7CB] bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700 transition hover:border-[#B8863B]"
                >
                  {copiadoTexto ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#1E6B52]" />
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
            )}
          </div>
        )}

        {/* Ticket Imprimible */}
        <div className="printable-area p-6 text-[#171412]">
          {loading ? (
            <TicketSkeleton />
          ) : error ? (
            <div className="rounded-xl bg-[#FBF2F2] p-4 text-sm text-[#7C1D24]">{error}</div>
          ) : comp ? (
            <div className="mx-auto max-w-sm rounded-2xl border border-[#E8E1D7] bg-white p-5 font-mono text-xs leading-relaxed">
              {/* Emisor */}
              <div className="border-b border-dashed border-stone-300 pb-4 text-center">
                <div className="mb-2 flex justify-center">
                  <BrandEmblem size={38} variant="light" />
                </div>
                <p className="font-display text-xl font-bold tracking-tight text-[#171412]">
                  {rest.name}
                </p>
                <p className="text-[11px] font-bold">RUC: {rest.ruc}</p>
                <p className="text-[11px] text-stone-500">{rest.address}</p>
                <p className="text-[11px] text-stone-500">Tel: {rest.phone}</p>
                <div className="mt-3 inline-block rounded-lg border border-[#171412] bg-[#FAF7F2] px-3.5 py-1 font-sans text-[11px] font-extrabold uppercase tracking-widest">
                  {comp.tipo_comprobante === 'FACTURA'
                    ? 'FACTURA ELECTRÓNICA'
                    : 'BOLETA DE VENTA ELECTRÓNICA'}
                </div>
                <p className="mt-1.5 text-base font-extrabold text-[#7C1D24]">
                  {comp.numero_completo}
                </p>
              </div>

              {/* Operación y cliente */}
              <div className="space-y-1 border-b border-dashed border-stone-300 py-3">
                <div className="flex justify-between">
                  <span className="text-stone-500">Fecha:</span>
                  <span className="font-semibold">{formatFechaHora(comp.emitido_en)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Ubicación:</span>
                  <span className="font-semibold">
                    Piso {comp.piso_numero} · {comp.mesa_codigo}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Pedido:</span>
                  <span className="font-semibold">{comp.pedido_codigo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Pago:</span>
                  <span className="font-semibold">
                    {METODO_PAGO_LABEL[comp.metodo_pago] || comp.metodo_pago}
                  </span>
                </div>
                {comp.codigo_operacion && (
                  <div className="flex justify-between">
                    <span className="text-stone-500">Operación:</span>
                    <span className="font-semibold">{comp.codigo_operacion}</span>
                  </div>
                )}
                <div className="pt-1.5">
                  <p className="text-stone-500">
                    Cliente ({comp.cliente_tipo_doc === 'SIN_DOC' ? 'Sin Doc.' : comp.cliente_tipo_doc}:{' '}
                    {comp.cliente_num_doc}):
                  </p>
                  <p className="font-bold uppercase text-[#171412]">{comp.cliente_nombre}</p>
                  {comp.cliente_direccion && (
                    <p className="text-[11px] text-stone-500">{comp.cliente_direccion}</p>
                  )}
                </div>
              </div>

              {/* Ítems */}
              <div className="border-b border-dashed border-stone-300 py-3">
                <div className="mb-1.5 flex justify-between font-bold text-stone-600">
                  <span>CANT. / DESCRIPCIÓN</span>
                  <span>IMPORTE</span>
                </div>
                <div className="space-y-1.5">
                  {(comp.items || []).map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold">{item.cantidad}x </span>
                        <span>{item.plato_nombre}</span>
                        {(item.termino_coccion || item.guarnicion) && (
                          <p className="pl-4 text-[10px] text-stone-500">
                            {[item.termino_coccion, item.guarnicion].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className="tabular-nums shrink-0 font-semibold">
                        {formatSoles(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Desglose IGV */}
              <div className="tabular-nums space-y-1 border-b border-dashed border-stone-300 py-3">
                <div className="flex justify-between">
                  <span className="text-stone-500">OP. GRAVADA:</span>
                  <span>{formatSoles(comp.op_gravada)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">IGV (18%):</span>
                  <span>{formatSoles(comp.igv)}</span>
                </div>
                <div className="flex justify-between pt-1.5 text-sm font-extrabold text-[#171412]">
                  <span>IMPORTE TOTAL:</span>
                  <span>{formatSoles(comp.total)}</span>
                </div>
                {comp.monto_recibido > 0 && comp.metodo_pago === 'EFECTIVO' && (
                  <div className="pt-1 text-[11px] text-stone-500">
                    <div className="flex justify-between">
                      <span>Recibido:</span>
                      <span>{formatSoles(comp.monto_recibido)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Vuelto:</span>
                      <span>{formatSoles(comp.vuelto)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3.5 text-center text-[11px] text-stone-500">
                <div className="mb-1 flex items-center justify-center gap-1 font-sans text-xs font-bold text-[#1E6B52]">
                  <CheckCircle2 className="h-4 w-4" />
                  Pago Verificado · Comprobante Emitido
                </div>
                <p>Precios incluyen IGV (18%) · Moneda: Soles (PEN)</p>
                <p className="font-display mt-1.5 text-sm font-semibold text-[#171412]">
                  ¡Gracias por elegir El Buen Sabor!
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
