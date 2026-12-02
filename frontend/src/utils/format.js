export function formatSoles(valor) {
  const num = Number(valor || 0);
  return `S/ ${num.toFixed(2)}`;
}

export function calcularDesgloseIGV(total) {
  const t = Number(Number(total || 0).toFixed(2));
  const opGravada = Number((t / 1.18).toFixed(2));
  const igv = Number((t - opGravada).toFixed(2));
  return { opGravada, igv, total: t };
}

export function formatHora(iso) {
  if (!iso) return '--:--';
  const d = new Date(iso);
  return d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

export function formatFechaHora(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  return d.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function minutosTranscurridos(iso) {
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

export const TERMINOS_COCCION = [
  { value: 'INGLES', label: 'Inglés (Jugoso)' },
  { value: 'MEDIO', label: 'Término Medio' },
  { value: 'TRES_CUARTOS', label: '3/4 (Recomendado)' },
  { value: 'BIEN_COCIDO', label: 'Bien Cocido' },
];

export const GUARNICIONES_PARRILLA = [
  'Papas fritas amarillas',
  'Papas doradas con chimichurri',
  'Arroz blanco graneado',
  'Ensalada fresca de la casa',
  'Papas fritas + Ensalada',
];

export const TERMINO_LABEL = {
  INGLES: 'Inglés',
  MEDIO: 'Término Medio',
  TRES_CUARTOS: '3/4',
  BIEN_COCIDO: 'Bien Cocido',
};

export const METODO_PAGO_LABEL = {
  TARJETA: 'Tarjeta (Visa / Mastercard)',
  YAPE: 'Yape',
  PLIN: 'Plin',
  EFECTIVO: 'Efectivo',
  POS_MOZO: 'POS en Mesa (Mozo)',
};

export const ESTADO_PEDIDO_META = {
  PENDIENTE_PAGO: {
    label: 'Pendiente de Pago',
    short: 'Por Pagar',
    color: 'bg-[#FBF4E6] text-[#8A5A14] border-[#E6CFA3]',
    step: 0,
    descripcion: 'Tu pedido espera cobro en mesa (Mozo) o en Caja para pasar a cocina.',
  },
  POR_VALIDAR_PAGO: {
    label: 'Validando Yape / Plin',
    short: 'Validando Pago',
    color: 'bg-[#F7EFFA] text-[#5B236A] border-[#DEC9E6]',
    step: 0,
    descripcion: 'Caja está verificando tu código de operación para iniciar tu pedido.',
  },
  PAGADO: {
    label: 'Pagado · En Cola de Cocina',
    short: 'En Cola',
    color: 'bg-sky-50 text-sky-900 border-sky-200',
    step: 1,
    descripcion: '¡Pago confirmado! Tu comanda ya está en cocina lista para prepararse.',
  },
  EN_PREPARACION: {
    label: 'En Preparación',
    short: 'Cocinando',
    color: 'bg-[#FDF2EC] text-[#A44114] border-[#F0CBB8]',
    step: 2,
    descripcion: 'Nuestros cocineros y parrilleros están preparando tu pedido al momento.',
  },
  LISTO: {
    label: '¡Listo! Mozo en Camino',
    short: 'Listo',
    color: 'bg-[#ECF6F2] text-[#1E6B52] border-[#BFE2D5]',
    step: 3,
    descripcion: 'Tu pedido salió de cocina. Tu mozo lo lleva ahora mismo a tu mesa.',
  },
  ENTREGADO: {
    label: 'Entregado',
    short: 'Entregado',
    color: 'bg-[#F3EDE3] text-stone-700 border-[#DFD7CB]',
    step: 4,
    descripcion: '¡Pedido entregado en tu mesa! ¡Buen provecho!',
  },
  CANCELADO: {
    label: 'Cancelado',
    short: 'Cancelado',
    color: 'bg-[#FBF2F2] text-[#7C1D24] border-[#E9C6C8]',
    step: -1,
    descripcion: 'Este pedido fue cancelado antes de ser pagado.',
  },
};
