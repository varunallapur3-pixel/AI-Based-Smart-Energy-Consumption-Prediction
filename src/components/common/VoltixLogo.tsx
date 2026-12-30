import React from 'react';

interface VoltixLogoProps {
  collapsed?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

/**
 * Custom VOLTIX Brand Mark:
 * Sculpted electric-lime & aqua-mint "V" with tilted orbital energy ring and glowing node.
 */
export const VoltixLogoMark: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="voltixLeftV" x1="8" y1="10" x2="34" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#D4FF6E" />
        <stop offset="55%" stopColor="#B7F34A" />
        <stop offset="100%" stopColor="#39D6C0" />
      </linearGradient>
      <linearGradient id="voltixRightV" x1="52" y1="12" x2="28" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#89A8B8" stopOpacity="0.9" />
        <stop offset="55%" stopColor="#39D6C0" />
        <stop offset="100%" stopColor="#1DE9B6" />
      </linearGradient>
      <linearGradient id="voltixOrbit" x1="6" y1="42" x2="58" y2="16" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#B7F34A" />
        <stop offset="55%" stopColor="#7CF29C" />
        <stop offset="100%" stopColor="#39D6C0" />
      </linearGradient>
      <filter id="voltixGlow" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Right Wing of V (Glass/Aqua) */}
    <path
      d="M35.5 14H48.5L34.5 52C33.6 54.4 30.4 54.4 29.5 52L27 45.2L35.5 14Z"
      fill="url(#voltixRightV)"
      fillOpacity="0.72"
      stroke="#39D6C0"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />

    {/* Left Wing of V (Electric Lime) */}
    <path
      d="M12.5 14H25.5L34 38.5L29.5 52L12.5 14Z"
      fill="url(#voltixLeftV)"
      stroke="#D4FF6E"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />

    {/* Tilted Orbital Ring */}
    <ellipse
      cx="32"
      cy="32"
      rx="26"
      ry="10.5"
      transform="rotate(-26 32 32)"
      stroke="url(#voltixOrbit)"
      strokeWidth="2.1"
      filter="url(#voltixGlow)"
    />

    {/* Glowing Orbital Node */}
    <circle cx="51" cy="18" r="3.4" fill="#D4FF6E" filter="url(#voltixGlow)" />
    <circle cx="51" cy="18" r="1.6" fill="#FFFFFF" />
  </svg>
);

export const VoltixLogo: React.FC<VoltixLogoProps> = ({
  collapsed = false,
  size = 'md',
  showTagline = true,
}) => {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';

  return (
    <div className="flex items-center gap-2.5">
      <VoltixLogoMark className={`${iconSize} shrink-0`} />
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="font-headline-md text-base font-bold tracking-[0.12em] text-[#F3F7F0]">
            VOLT<span className="text-[#B7F34A]">I</span><span className="text-[#39D6C0]">X</span>
          </span>
          {showTagline && (
            <span className="text-[9px] font-mono text-[#8997A9] tracking-[0.14em] uppercase mt-1">
              Smart Energy
            </span>
          )}
        </div>
      )}
    </div>
  );
};
