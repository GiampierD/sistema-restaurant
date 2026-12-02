import { AlertCircle } from 'lucide-react';

/**
 * Mensaje de validación inline coherente con el sistema visual de El Buen Sabor.
 */
export default function FormError({ error }) {
  if (!error?.message) return null;
  return (
    <p
      role="alert"
      className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#7C1D24]"
    >
      <AlertCircle className="h-3 w-3 shrink-0" />
      <span>{error.message}</span>
    </p>
  );
}
