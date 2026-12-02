/**
 * Identidad visual SVG de El Buen Sabor — Alta Cocina Criolla & Parrillas.
 * Emblema geométrico de rombo andino + llama de brasa en oro bruñido.
 */
export function BrandEmblem({ size = 40, variant = 'dark' }) {
  const bg =
    variant === 'burgundy'
      ? '#7C1D24'
      : variant === 'light'
      ? '#FAF7F2'
      : '#171412';
  const border =
    variant === 'light' ? '#B8863B' : '#C89B54';
  const flameOuter =
    variant === 'light' ? '#7C1D24' : '#D5AB67';
  const flameInner =
    variant === 'light' ? '#B8863B' : '#FAF7F2';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1.5" y="1.5" width="45" height="45" rx="12" fill={bg} stroke={border} strokeWidth="1.5" />
      {/* Marco interior tipo rombo sutil */}
      <path
        d="M24 6.5L41.5 24L24 41.5L6.5 24L24 6.5Z"
        stroke={border}
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      {/* Llama estilizada de parrilla al carbón */}
      <path
        d="M24.2 12C24.2 12 31.8 18.2 31.8 25.4C31.8 29.9 28.4 33.4 24 33.4C19.6 33.4 16.2 29.9 16.2 25.4C16.2 22.7 17.5 20.1 19.3 18.2C19.1 20.3 20.1 21.8 21.5 22.3C20.9 18.5 22.2 14.7 24.2 12Z"
        fill={flameOuter}
      />
      <path
        d="M24 21.2C24 21.2 27.6 24.1 27.6 27.4C27.6 29.5 26 31.2 24 31.2C22 31.2 20.4 29.5 20.4 27.4C20.4 25.7 21.7 23.6 24 21.2Z"
        fill={flameInner}
        fillOpacity="0.92"
      />
      {/* Base de brasa */}
      <path d="M18 36.2H30" stroke={border} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function BrandLockup({
  theme = 'light', // 'light' (texto oscuro) | 'dark' (texto claro)
  size = 'md',     // 'sm' | 'md' | 'lg'
  subtitle = 'Criolla & Parrillas',
}) {
  const iconSize = size === 'sm' ? 34 : size === 'lg' ? 46 : 40;
  const titleCls =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
      ? 'text-2xl sm:text-3xl'
      : 'text-xl';

  return (
    <div className="flex items-center gap-3">
      <BrandEmblem size={iconSize} variant={theme === 'dark' ? 'dark' : 'burgundy'} />
      <div className="leading-none">
        <p
          className={`font-display font-bold tracking-tight ${titleCls} ${
            theme === 'dark' ? 'text-[#FAF7F2]' : 'text-[#171412]'
          }`}
        >
          El Buen Sabor
        </p>
        {subtitle && (
          <p
            className={`mt-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] ${
              theme === 'dark' ? 'text-[#D5AB67]' : 'text-[#9A6E2D]'
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
