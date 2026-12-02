import { CreditCard, Clock, Flame, BellRing, CheckCircle2, XCircle } from 'lucide-react';
import { ESTADO_PEDIDO_META, formatHora } from '../utils/format.js';

const PASOS = [
  { key: 'PAGO', label: 'Pago', icon: CreditCard },
  { key: 'COLA', label: 'En Cocina', icon: Clock },
  { key: 'PREP', label: 'Cocinando', icon: Flame },
  { key: 'LISTO', label: 'Listo', icon: BellRing },
  { key: 'ENTREGADO', label: 'Entregado', icon: CheckCircle2 },
];

export default function OrderStatusStepper({ pedido }) {
  const meta = ESTADO_PEDIDO_META[pedido.estado] || ESTADO_PEDIDO_META.PENDIENTE_PAGO;

  if (pedido.estado === 'CANCELADO') {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-[#E9C6C8] bg-[#FBF2F2] px-3.5 py-2.5 text-xs text-[#7C1D24]">
        <XCircle className="h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">Pedido Cancelado</p>
          <p className="opacity-85">{meta.descripcion}</p>
        </div>
      </div>
    );
  }

  const currentStep = meta.step;
  const timestamps = [
    pedido.pagado_en || pedido.created_at,
    pedido.pagado_en,
    pedido.en_preparacion_en,
    pedido.listo_en,
    pedido.entregado_en,
  ];

  return (
    <div className="space-y-3">
      <div className="relative flex items-start justify-between">
        <div className="absolute top-4 right-5 left-5 h-0.5 rounded-full bg-[#E8E1D7]" />
        <div
          className="absolute top-4 left-5 h-0.5 rounded-full bg-gradient-to-r from-[#B8863B] via-[#C2541F] to-[#1E6B52] transition-all duration-500"
          style={{
            width: currentStep <= 0 ? '0%' : `calc(${(currentStep / (PASOS.length - 1)) * 100}% - 2.5rem)`,
          }}
        />

        {PASOS.map((paso, idx) => {
          const Icon = paso.icon;
          const completado = currentStep > idx || (idx === 4 && currentStep === 4);
          const actual = currentStep === idx && currentStep < 4;
          const esperandoPago = idx === 0 && currentStep === 0;

          let circleCls = 'border-[#DFD7CB] bg-white text-stone-400';
          if (completado) {
            circleCls = 'border-[#1E6B52] bg-[#1E6B52] text-white shadow-xs';
          } else if (esperandoPago) {
            circleCls = 'border-[#B8863B] bg-[#B8863B] text-[#171412] animate-pulse shadow-sm';
          } else if (actual) {
            circleCls =
              idx === 2
                ? 'border-[#C2541F] bg-[#C2541F] text-white animate-pulse shadow-sm'
                : 'border-[#7C1D24] bg-[#7C1D24] text-white animate-pulse shadow-sm';
          }

          return (
            <div key={paso.key} className="relative z-10 flex w-1/5 flex-col items-center text-center">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all duration-300 ${circleCls}`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
              <span
                className={`mt-1.5 text-[11px] leading-tight font-semibold ${
                  completado || actual ? 'text-[#171412]' : 'text-stone-400'
                }`}
              >
                {paso.label}
              </span>
              {timestamps[idx] && (completado || (actual && idx > 0)) && (
                <span className="tabular-nums mt-0.5 text-[10px] text-stone-400">
                  {formatHora(timestamps[idx])}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${meta.color}`}>
        <span className="font-bold">{meta.label}: </span>
        {meta.descripcion}
        {pedido.estado === 'EN_PREPARACION' && pedido.tiempo_estimado_min && (
          <span className="ml-1 font-bold">(~{pedido.tiempo_estimado_min} min)</span>
        )}
      </div>
    </div>
  );
}
