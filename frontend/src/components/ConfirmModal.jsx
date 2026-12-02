import { AlertTriangle, HelpCircle, X } from 'lucide-react';

/**
 * Modal editorial de confirmación que reemplaza los window.confirm() nativos del navegador.
 */
export default function ConfirmModal({
  open,
  title = '¿Confirmar acción?',
  description = '',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  tone = 'danger', // 'danger' | 'warning' | 'primary'
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  const toneStyles = {
    danger: {
      iconBg: 'bg-[#FBF2F2] text-[#7C1D24] ring-[#E9C6C8]',
      btn: 'bg-[#7C1D24] text-white hover:bg-[#5C141A]',
      Icon: AlertTriangle,
    },
    warning: {
      iconBg: 'bg-[#FBF4E6] text-[#9A6518] ring-[#E6CFA3]',
      btn: 'bg-[#171412] text-[#D5AB67] hover:bg-[#241F1C]',
      Icon: AlertTriangle,
    },
    primary: {
      iconBg: 'bg-[#F6ECDA] text-[#9A6E2D] ring-[#DFD1BA]',
      btn: 'bg-[#171412] text-[#D5AB67] hover:bg-[#241F1C]',
      Icon: HelpCircle,
    },
  };

  const style = toneStyles[tone] || toneStyles.danger;
  const Icon = style.Icon;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={() => !loading && onCancel?.()}
    >
      <div
        className="animate-fade-up w-full max-w-md rounded-3xl border border-[#E8E1D7] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${style.iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Cerrar"
            className="rounded-full p-1 text-stone-400 transition hover:bg-[#FAF7F2] hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="font-display mt-4 text-2xl font-semibold leading-tight text-[#171412]">
          {title}
        </h3>
        {description && (
          <p className="mt-2 text-xs leading-relaxed text-stone-600">{description}</p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-full border border-[#DFD7CB] bg-white px-5 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-[#FAF7F2] disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`rounded-full px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-xs transition disabled:opacity-50 ${style.btn}`}
          >
            {loading ? 'Procesando...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
