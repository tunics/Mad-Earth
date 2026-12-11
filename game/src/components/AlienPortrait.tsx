import React from 'react';

interface AlienPortraitProps {
  seed: number;
  skinColor?: string;
  accentColor?: string;
  mood?: 'normal' | 'mocking' | 'furious' | 'smug';
  mafiaHat?: boolean;
  size?: number;
  className?: string;
}

function h(seed: number, salt: number): number {
  let x = (seed ^ (salt * 1597334677)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0;
  return (x ^ (x >>> 13)) >>> 0;
}

export const AlienPortrait: React.FC<AlienPortraitProps> = ({
  seed,
  skinColor = '#4ade80',
  accentColor = '#facc15',
  mood = 'normal',
  mafiaHat = false,
  size = 64,
  className = '',
}) => {
  const headKind = h(seed, 1) % 4; // 0=bulbous, 1=horned, 2=wide, 3=tall
  const eyeKind = h(seed, 2) % 4; // 0=3 eyes, 1=visor, 2=big saucers, 3=shady shades
  const extraKind = h(seed, 3) % 4; // 0=antennae, 1=crown/collar, 2=horns, 3=mohawk fins

  const isFurious = mood === 'furious';
  const isMocking = mood === 'mocking' || mood === 'smug';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`rounded-lg shrink-0 select-none ring-1 ${
        isFurious ? 'ring-red-500 shadow-[0_0_14px_rgba(239,68,68,0.55)]' : 'ring-zinc-700'
      } ${className}`}
    >
      <rect width="100" height="100" rx="10" fill={isFurious ? '#2a0b0e' : '#111421'} />
      <circle cx="50" cy="46" r="40" fill={accentColor} opacity={isFurious ? 0.25 : 0.14} />

      {/* Headgear / Antennae / Horns */}
      {extraKind === 0 && (
        <g stroke={skinColor} strokeWidth="3.5" fill="none">
          <path d="M36,24 Q28,8 22,12" />
          <path d="M64,24 Q72,8 78,12" />
          <circle cx="22" cy="12" r="4" fill={accentColor} stroke="none" />
          <circle cx="78" cy="12" r="4" fill={accentColor} stroke="none" />
        </g>
      )}
      {extraKind === 2 && (
        <g fill={accentColor} stroke="#090a0f" strokeWidth="1.5">
          <polygon points="30,30 16,12 38,22" />
          <polygon points="70,30 84,12 62,22" />
        </g>
      )}
      {extraKind === 3 && (
        <polygon points="44,22 50,5 56,22" fill={accentColor} stroke="#090a0f" strokeWidth="1.5" />
      )}

      {/* Luxury Alien Suit / Cape */}
      <path d="M12,100 Q18,74 36,74 L64,74 Q82,74 88,100 Z" fill="#18181b" stroke={accentColor} strokeWidth="2.5" />
      <polygon points="42,75 50,94 58,75" fill={accentColor} />

      {/* Alien Head */}
      {headKind === 0 && (
        <path d="M22,42 Q22,16 50,16 Q78,16 78,42 Q76,72 50,76 Q24,72 22,42 Z" fill={skinColor} stroke="#090a0f" strokeWidth="2" />
      )}
      {headKind === 1 && (
        <rect x="24" y="20" width="52" height="54" rx="18" fill={skinColor} stroke="#090a0f" strokeWidth="2" />
      )}
      {headKind === 2 && (
        <ellipse cx="50" cy="48" rx="30" ry="25" fill={skinColor} stroke="#090a0f" strokeWidth="2" />
      )}
      {headKind === 3 && (
        <ellipse cx="50" cy="46" rx="23" ry="30" fill={skinColor} stroke="#090a0f" strokeWidth="2" />
      )}

      {/* Crown for extraKind 1 (hidden when wearing Mafia Fedora) */}
      {extraKind === 1 && !mafiaHat && (
        <polygon points="34,22 38,10 45,18 50,8 55,18 62,10 66,22" fill={accentColor} stroke="#090a0f" strokeWidth="1.5" />
      )}

      {/* Alien Mafia Loan Shark Fedora + Pinstripe + Glowing Red Cigar */}
      {mafiaHat && (
        <g>
          {/* Fedora Crown & Brim */}
          <ellipse cx="50" cy="24" rx="34" ry="6" fill="#0f0f14" stroke="#ef4444" strokeWidth="1.5" />
          <path d="M26,23 L32,6 Q50,2 68,6 L74,23 Z" fill="#18181f" stroke="#090a0f" strokeWidth="1.5" />
          <rect x="29" y="18" width="42" height="4.5" fill="#dc2626" />
          {/* Pinstripes on suit */}
          <line x1="25" y1="78" x2="22" y2="98" stroke="#52525b" strokeWidth="1" />
          <line x1="33" y1="76" x2="31" y2="98" stroke="#52525b" strokeWidth="1" />
          <line x1="67" y1="76" x2="69" y2="98" stroke="#52525b" strokeWidth="1" />
          <line x1="75" y1="78" x2="78" y2="98" stroke="#52525b" strokeWidth="1" />
        </g>
      )}

      {/* Eyes */}
      {eyeKind === 0 && (
        <g>
          <ellipse cx="38" cy="46" rx="6" ry="5" fill="#090a0f" />
          <ellipse cx="62" cy="46" rx="6" ry="5" fill="#090a0f" />
          <circle cx="50" cy="34" r="4.5" fill={accentColor} stroke="#090a0f" strokeWidth="1.5" />
          <circle cx="50" cy="34" r="2" fill="#090a0f" />
          <circle cx="39" cy="45" r="2" fill={isFurious ? '#ef4444' : '#ffffff'} />
          <circle cx="61" cy="45" r="2" fill={isFurious ? '#ef4444' : '#ffffff'} />
        </g>
      )}
      {eyeKind === 1 && (
        <g>
          <rect x="27" y="39" width="46" height="12" rx="6" fill="#090a0f" stroke={accentColor} strokeWidth="2" />
          <rect x="33" y="43" width="34" height="4" rx="2" fill={isFurious ? '#ef4444' : accentColor} />
        </g>
      )}
      {eyeKind === 2 && (
        <g>
          <ellipse cx="38" cy="46" rx="9" ry="7" fill="#090a0f" />
          <ellipse cx="62" cy="46" rx="9" ry="7" fill="#090a0f" />
          <circle cx="36" cy="44" r="2.6" fill={isFurious ? '#ef4444' : '#38bdf8'} />
          <circle cx="60" cy="44" r="2.6" fill={isFurious ? '#ef4444' : '#38bdf8'} />
        </g>
      )}
      {eyeKind === 3 && (
        <g>
          <polygon points="28,40 48,43 46,52 30,50" fill="#090a0f" stroke={accentColor} strokeWidth="1.8" />
          <polygon points="72,40 52,43 54,52 70,50" fill="#090a0f" stroke={accentColor} strokeWidth="1.8" />
          <line x1="48" y1="45" x2="52" y2="45" stroke={accentColor} strokeWidth="2" />
        </g>
      )}

      {/* Angry Eyebrows if furious */}
      {isFurious && (
        <g stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round">
          <line x1="30" y1="34" x2="46" y2="40" />
          <line x1="70" y1="34" x2="54" y2="40" />
        </g>
      )}

      {/* Mouth */}
      {isFurious ? (
        <path d="M37,65 Q50,55 63,65 L60,68 Q50,61 40,68 Z" fill="#090a0f" stroke="#ef4444" strokeWidth="1.2" />
      ) : isMocking ? (
        <path d="M36,59 Q50,72 65,57 Q50,64 36,59 Z" fill="#090a0f" stroke="#f8fafc" strokeWidth="1.2" />
      ) : (
        <path d="M39,62 Q50,67 61,61" fill="none" stroke="#090a0f" strokeWidth="2.8" strokeLinecap="round" />
      )}

      {/* Glowing Mafia Cigar */}
      {mafiaHat && (
        <g>
          <line x1="58" y1="63" x2="82" y2="68" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
          <circle cx="83" cy="68" r="2.6" fill="#ef4444" />
          <circle cx="84" cy="68" r="1.2" fill="#fde047" />
          <path d="M84,63 Q89,55 84,48 Q91,42 86,35" fill="none" stroke="#a1a1aa" strokeWidth="1.4" opacity="0.65" />
        </g>
      )}
    </svg>
  );
};
