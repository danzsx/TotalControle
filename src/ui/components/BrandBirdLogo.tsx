import React, { useId } from 'react';

interface BrandBirdLogoProps {
  className?: string;
  title?: string;
}

/**
 * Logotipo mascote TotalControle: passarinho azul alegre e limpo,
 * alinhado à paleta serena do aplicativo (céu / azul-cobalto).
 */
export const BrandBirdLogo: React.FC<BrandBirdLogoProps> = ({
  className = 'w-9 h-9',
  title = 'TotalControle',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `bird-bg-${uid}`;
  const bodyId = `bird-body-${uid}`;
  const wingId = `bird-wing-${uid}`;
  const beakId = `bird-beak-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={bodyId} x1="16" y1="14" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={wingId} x1="18" y1="28" x2="38" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="100%" stopColor="#60A5FA" />
        </linearGradient>
        <linearGradient id={beakId} x1="46" y1="25" x2="56" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Emblema arredondado suave */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="18"
        fill={`url(#${bgId})`}
        className="dark:fill-[#162033]"
      />
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="17.5"
        stroke="#BFDBFE"
        strokeOpacity="0.85"
        className="dark:stroke-sky-400/25"
      />

      {/* Sombra suave sob o passarinho */}
      <ellipse
        cx="33"
        cy="51.5"
        rx="12.5"
        ry="2.6"
        fill="#2563EB"
        fillOpacity="0.14"
        className="dark:fill-black/40"
      />

      {/* Rabinho alegre */}
      <path
        d="M19.5 38.5L11.5 34.5C10.4 34 10.7 32.3 11.9 32.1L19.8 31.2L14 27.6C13.1 27 13.7 25.6 14.8 25.8L22.2 27.2L19.5 38.5Z"
        fill="#2563EB"
      />

      {/* Topete simpático */}
      <path
        d="M32.5 17.5C32.2 13.2 35.8 10.8 38.4 12.2C36.8 13.3 36.4 15.2 36.8 17.2C38.4 14.5 41.8 13.9 43 15.7C41 16.5 39.8 18 39.2 19.6L32.5 17.5Z"
        fill="#38BDF8"
      />

      {/* Corpo principal arredondado */}
      <path
        d="M17.5 34.8C17.5 23.6 25.8 16.2 35.8 16.2C44.5 16.2 49.8 21.8 49.8 29.5C49.8 40.6 41.2 49 29.8 49C22.4 49 17.5 43.2 17.5 34.8Z"
        fill={`url(#${bodyId})`}
      />

      {/* Barriguinha clara suave */}
      <path
        d="M27.2 46.8C35.8 47.6 45.6 42.2 47.6 33.4C44.4 35.8 39.8 37.2 35.2 37.2C29.4 37.2 25.4 41.2 27.2 46.8Z"
        fill="#E0F2FE"
        fillOpacity="0.92"
      />

      {/* Asinha curva suave */}
      <path
        d="M21.2 32.6C21.2 28.4 25.2 26.2 29.8 27.2C34.2 28.1 37.4 31.8 36.8 36C36.2 40.1 31.2 42 26.4 40.6C22.8 39.5 21.2 36.2 21.2 32.6Z"
        fill={`url(#${wingId})`}
      />
      {/* Detalhe luminoso na asa */}
      <path
        d="M24.2 31.2C26.4 29.6 30.2 29.8 32.8 31.8"
        stroke="#E0F2FE"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.75"
      />

      {/* Bico dourado sorridente */}
      <path
        d="M48.2 25.6L55.2 27.6C56.1 27.9 56.1 29.1 55.2 29.5L48.4 31.4C47.5 29.5 47.5 27.4 48.2 25.6Z"
        fill={`url(#${beakId})`}
      />
      <path
        d="M48.5 28.8L53.8 28.6"
        stroke="#B45309"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeOpacity="0.55"
      />

      {/* Bochecha rosada discreta */}
      <ellipse cx="44.2" cy="30.6" rx="2.6" ry="1.6" fill="#FDA4AF" fillOpacity="0.6" />

      {/* Olho alegre com brilho */}
      <circle cx="42.2" cy="25.2" r="2.8" fill="#0F172A" />
      <circle cx="43.1" cy="24.2" r="1.05" fill="#FFFFFF" />
      <circle cx="41.2" cy="26.1" r="0.45" fill="#FFFFFF" fillOpacity="0.85" />
    </svg>
  );
};
