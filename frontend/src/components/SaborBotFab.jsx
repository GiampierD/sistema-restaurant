import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/**
 * Mini avatar animado de SaborBot para la cabecera del chat.
 */
export function SaborBotMiniAvatar({ size = 40 }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B241F] to-[#171412] p-1 ring-1 ring-[#D5AB67]/50 shadow-inner"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="sbMiniGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F4D38B" />
            <stop offset="100%" stopColor="#B8863B" />
          </linearGradient>
          <linearGradient id="sbMiniHat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E9DFCF" />
          </linearGradient>
        </defs>

        {/* Gorro de chef estilizado */}
        <path
          d="M20 22 C17 15 22 10 27 12 C29 7 35 7 37 12 C42 10 47 15 44 22 Z"
          fill="url(#sbMiniHat)"
          stroke="#D5AB67"
          strokeWidth="1.2"
        />
        <rect x="20" y="20" width="24" height="4" rx="2" fill="url(#sbMiniGold)" />

        {/* Orejas doradas */}
        <rect x="8" y="33" width="5" height="12" rx="2.5" fill="url(#sbMiniGold)" />
        <rect x="51" y="33" width="5" height="12" rx="2.5" fill="url(#sbMiniGold)" />

        {/* Cabeza */}
        <rect
          x="12"
          y="23"
          width="40"
          height="32"
          rx="14"
          fill="#26211E"
          stroke="url(#sbMiniGold)"
          strokeWidth="2"
        />
        {/* Visor oscuro */}
        <rect x="17" y="29" width="30" height="20" rx="9" fill="#0F0D0C" />

        {/* Ojos brillantes con parpadeo */}
        <g className="saborbot-eyes">
          <ellipse cx="26" cy="38" rx="3.3" ry="3.8" fill="#F6D07C" />
          <circle cx="27" cy="36.8" r="1.1" fill="#FFFDF7" />
          <ellipse cx="38" cy="38" rx="3.3" ry="3.8" fill="#F6D07C" />
          <circle cx="39" cy="36.8" r="1.1" fill="#FFFDF7" />
        </g>

        {/* Sonrisa cálida */}
        <path
          d="M27.5 43.8 Q32 47.2 36.5 43.8"
          fill="none"
          stroke="#D5AB67"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Botón flotante animado tipo mascota robot concierge (SaborBot) para la esquina inferior derecha.
 * Se eleva automáticamente cuando aparece la barra flotante del carrito para no superponerse.
 */
export default function SaborBotFab({ onClick, hidden = false, liftForCart = false }) {
  const [mostrarGlobo, setMostrarGlobo] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setMostrarGlobo(false), 7500);
    return () => clearTimeout(t);
  }, []);

  if (hidden) return null;

  return (
    <div
      className={`fixed right-3.5 z-40 flex items-end gap-2 transition-all duration-300 sm:right-6 ${
        liftForCart ? 'bottom-24 sm:bottom-24' : 'bottom-4 sm:bottom-6'
      }`}
    >
      {/* Globo de bienvenida animado (desaparece suavemente o se puede cerrar) */}
      {mostrarGlobo && (
        <div className="animate-fade-up relative mb-5 max-w-[172px] rounded-2xl rounded-br-sm border border-[#DFD1BA] bg-white/95 px-3 py-2 text-left shadow-lg backdrop-blur-xs sm:max-w-[195px] sm:px-3.5 sm:py-2.5">
          <button
            type="button"
            aria-label="Ocultar mensaje"
            onClick={(e) => {
              e.stopPropagation();
              setMostrarGlobo(false);
            }}
            className="absolute -top-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full border border-[#E8E1D7] bg-white text-stone-400 shadow-xs hover:text-stone-700"
          >
            <X className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMostrarGlobo(false);
              onClick();
            }}
            className="text-left"
          >
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A6E2D]">
              SaborBot · IA
            </p>
            <p className="mt-0.5 text-xs font-semibold leading-snug text-[#171412]">
              ¿Te ayudo a armar tu pedido ideal?
            </p>
          </button>
        </div>
      )}

      {/* Mascota Robot Animada Flotante (no es un botón circular plano) */}
      <button
        type="button"
        onClick={() => {
          setMostrarGlobo(false);
          onClick();
        }}
        aria-label="Abrir SaborBot, asistente gastronómico"
        className="group relative flex flex-col items-center focus:outline-none"
      >
        {/* Halo cálido pulsante detrás del robot */}
        <span className="saborbot-halo pointer-events-none absolute top-3 h-16 w-16 rounded-full bg-radial from-[#D5AB67]/45 via-[#7C1D24]/20 to-transparent blur-md sm:h-20 sm:w-20" />

        {/* Ilustración SVG 3D-shaded con animaciones */}
        <div className="relative h-[86px] w-[78px] transition-transform duration-300 group-hover:scale-108 group-active:scale-95 sm:h-[96px] sm:w-[86px]">
          <svg
            viewBox="0 0 110 124"
            className="h-full w-full overflow-visible drop-shadow-[0_10px_14px_rgba(23,20,18,0.28)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="sbBodyShell" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFDF9" />
                <stop offset="55%" stopColor="#F1E8DA" />
                <stop offset="100%" stopColor="#D7C7B0" />
              </linearGradient>
              <linearGradient id="sbGoldGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F8DC99" />
                <stop offset="50%" stopColor="#D5AB67" />
                <stop offset="100%" stopColor="#9A6E2D" />
              </linearGradient>
              <linearGradient id="sbVisor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#26201C" />
                <stop offset="100%" stopColor="#0E0C0B" />
              </linearGradient>
              <linearGradient id="sbBurgundy" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#9B262F" />
                <stop offset="100%" stopColor="#5C141A" />
              </linearGradient>
              <radialGradient id="sbFlameGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFE8A3" />
                <stop offset="60%" stopColor="#E69A32" />
                <stop offset="100%" stopColor="#B8531E" />
              </radialGradient>
            </defs>

            {/* Sombra de levitación en el suelo (se contrae al subir) */}
            <ellipse
              cx="55"
              cy="117"
              rx="25"
              ry="5.5"
              fill="#171412"
              className="saborbot-shadow"
            />

            {/* Grupo principal que levita */}
            <g className="saborbot-float">
              {/* Propulsor cálido debajo del torso */}
              <ellipse
                cx="55"
                cy="104"
                rx="11"
                ry="4"
                fill="url(#sbFlameGlow)"
                className="saborbot-ember"
              />

              {/* Brazo izquierdo flotante */}
              <g>
                <rect
                  x="13"
                  y="73"
                  width="11"
                  height="21"
                  rx="5.5"
                  transform="rotate(14 18 78)"
                  fill="url(#sbBodyShell)"
                  stroke="#B8863B"
                  strokeWidth="1.6"
                />
                <circle cx="16" cy="92" r="4" fill="url(#sbGoldGrad)" />
              </g>

              {/* Brazo derecho SALUDANDO */}
              <g className="saborbot-arm-wave">
                <rect
                  x="86"
                  y="60"
                  width="11"
                  height="22"
                  rx="5.5"
                  transform="rotate(-38 91 71)"
                  fill="url(#sbBodyShell)"
                  stroke="#B8863B"
                  strokeWidth="1.6"
                />
                <circle cx="97" cy="61" r="4.5" fill="url(#sbGoldGrad)" />
              </g>

              {/* Torso compacto */}
              <path
                d="M32 72 C32 66 78 66 78 72 L74 96 C72 102 64 105 55 105 C46 105 38 102 36 96 Z"
                fill="url(#sbBodyShell)"
                stroke="#B8863B"
                strokeWidth="1.8"
              />

              {/* Pañuelo / delantal borgoña gastronómico */}
              <path
                d="M35 72 Q55 82 75 72 L73 82 Q55 91 37 82 Z"
                fill="url(#sbBurgundy)"
              />

              {/* Núcleo brasa dorada en el pecho */}
              <circle cx="55" cy="91" r="7" fill="#171412" stroke="#D5AB67" strokeWidth="1.4" />
              <path
                d="M55 86.2 C57.2 88.8 58.6 90.4 58.6 92.4 C58.6 94.4 57 95.8 55 95.8 C53 95.8 51.4 94.4 51.4 92.4 C51.4 90.4 52.8 88.8 55 86.2 Z"
                fill="url(#sbFlameGlow)"
                className="saborbot-ember"
              />

              {/* Cuello */}
              <rect x="46" y="62" width="18" height="8" rx="4" fill="#2B241F" />

              {/* Orejas / pods laterales dorados */}
              <rect x="16" y="39" width="7" height="17" rx="3.5" fill="url(#sbGoldGrad)" />
              <rect x="87" y="39" width="7" height="17" rx="3.5" fill="url(#sbGoldGrad)" />

              {/* Cabeza estilizada */}
              <rect
                x="22"
                y="24"
                width="66"
                height="44"
                rx="20"
                fill="url(#sbBodyShell)"
                stroke="url(#sbGoldGrad)"
                strokeWidth="2.2"
              />

              {/* Visor frontal oscuro */}
              <rect
                x="28"
                y="31"
                width="54"
                height="30"
                rx="13"
                fill="url(#sbVisor)"
                stroke="#3A312A"
                strokeWidth="1"
              />

              {/* Reflejo cristal en visor */}
              <path
                d="M35 34.5 Q55 32 74 35.5"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.16"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Mejillas rosadas cálidas */}
              <ellipse cx="36" cy="51" rx="3.6" ry="1.8" fill="#C94B53" opacity="0.55" />
              <ellipse cx="74" cy="51" rx="3.6" ry="1.8" fill="#C94B53" opacity="0.55" />

              {/* Ojos LED expresivos con parpadeo */}
              <g className="saborbot-eyes">
                <ellipse cx="44" cy="44" rx="4.8" ry="5.6" fill="#F8DC99" />
                <circle cx="45.6" cy="42.2" r="1.7" fill="#FFFFFF" />
                <ellipse cx="66" cy="44" rx="4.8" ry="5.6" fill="#F8DC99" />
                <circle cx="67.6" cy="42.2" r="1.7" fill="#FFFFFF" />
              </g>

              {/* Sonrisa amigable */}
              <path
                d="M48 53 Q55 58 62 53"
                fill="none"
                stroke="#D5AB67"
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              {/* Gorro de Chef sobre la cabeza + antena dorada sutil */}
              <path
                d="M35 24 C30 14 38 7 46 10 C49 3 61 3 64 10 C72 7 80 14 75 24 Z"
                fill="#FFFFFF"
                stroke="#D5AB67"
                strokeWidth="1.6"
              />
              {/* Pliegues sutiles del gorro */}
              <path
                d="M46 13 C46 17 46 19 46 21 M55 11 C55 16 55 18 55 21 M64 13 C64 17 64 19 64 21"
                stroke="#E5D7BF"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              {/* Cinta dorada del gorro */}
              <rect x="34" y="21" width="42" height="5.5" rx="2.75" fill="url(#sbGoldGrad)" />
              {/* Punto LED activo sobre el gorro */}
              <circle
                cx="55"
                cy="4.5"
                r="3.2"
                fill="url(#sbFlameGlow)"
                className="saborbot-ember"
              />
            </g>
          </svg>
        </div>

        {/* Etiqueta limpia debajo del robot */}
        <span className="-mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#D5AB67]/70 bg-[#171412] px-3 py-1 text-[10px] font-extrabold tracking-wide text-[#F6ECDA] shadow-md transition group-hover:border-[#F8DC99] group-hover:bg-[#241F1C]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          SaborBot
        </span>
      </button>
    </div>
  );
}
