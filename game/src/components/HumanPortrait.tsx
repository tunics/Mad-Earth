import React from 'react';

interface HumanPortraitProps {
  seed: number;
  teamPrimary?: string;
  teamAccent?: string;
  scars?: number;
  alive?: boolean;
  hasTitle?: boolean;
  size?: number;
  className?: string;
  onClick?: (e: React.MouseEvent<SVGSVGElement>) => void;
  title?: string;
}

function hashStep(s: number, salt: number): number {
  let x = (s ^ (salt * 2654435761)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const SKIN_TONES = [
  '#f6d7c3',
  '#efc2a4',
  '#dfa27c',
  '#c68657',
  '#9e6138',
  '#7a4626',
  '#5a321a',
  '#e7c4b0',
];

const HAIR_COLORS = [
  '#18181b',
  '#3f2718',
  '#7c3f1d',
  '#d97706',
  '#eab308',
  '#e5e7eb',
  '#dc2626',
  '#2563eb',
  '#db2777',
  '#10b981',
  '#7c3aed',
];

const LIP_COLORS = [
  null,
  null,
  null,
  '#dc2626', // bold red lipstick (gender-free!)
  '#db2777', // neon pink lipstick
  '#7c3aed', // purple goth lipstick
  '#18181b', // black punk lipstick
];

const BG_TINTS = [
  '#1e1b2e',
  '#17222b',
  '#241b17',
  '#18241e',
  '#231826',
  '#1b202c',
];

export const HumanPortrait: React.FC<HumanPortraitProps> = ({
  seed,
  teamPrimary = '#64748b',
  teamAccent = '#facc15',
  scars = 0,
  alive = true,
  hasTitle = false,
  size = 64,
  className = '',
  onClick,
  title,
}) => {
  const skin = SKIN_TONES[hashStep(seed, 1) % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[hashStep(seed, 2) % HAIR_COLORS.length];
  const hairStyle = hashStep(seed, 3) % 9; // 0=bald,1=short,2=mohawk,3=long,4=bob,5=spiky,6=afro,7=bun,8=sidecut
  const faceShape = hashStep(seed, 4) % 3;
  const eyeStyle = hashStep(seed, 5) % 4;
  const beardStyle = hashStep(seed, 6) % 6; // 0-2 none, 3=stubble, 4=goatee, 5=full beard
  const lipColor = LIP_COLORS[hashStep(seed, 7) % LIP_COLORS.length];
  const accessory = hashStep(seed, 8) % 7; // 0-2 none, 3=goggles, 4=shades, 5=earrings, 6=headband
  const tattoo = hashStep(seed, 9) % 5; // 0-2 none, 3=cheek lightning, 4=brow dots/stripe
  const bg = BG_TINTS[hashStep(seed, 10) % BG_TINTS.length];
  const eyebrowTilt = (hashStep(seed, 11) % 3) - 1; // -1 angry, 0 neutral, 1 raised

  const jawRx = faceShape === 0 ? 22 : faceShape === 1 ? 25 : 20;
  const jawRy = faceShape === 0 ? 27 : faceShape === 1 ? 25 : 29;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      onClick={onClick}
      className={`rounded-lg shrink-0 select-none ${
        hasTitle ? 'ring-2 ring-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.5)]' : 'ring-1 ring-zinc-700'
      } ${onClick ? 'cursor-pointer hover:ring-2 hover:ring-cyan-400 hover:scale-105 transition-transform' : ''} ${className}`}
      style={{
        filter: alive ? undefined : 'grayscale(100%) sepia(28%) contrast(1.08)',
      }}
    >
      <title>{title ?? (onClick ? 'Clique na foto para abrir o Dossiê Completo' : undefined)}</title>
      {/* Background */}
      <rect width="100" height="100" rx="10" fill={bg} />
      <circle cx="50" cy="45" r="42" fill={teamPrimary} opacity="0.14" />

      {/* Long / Afro Back Hair Layer */}
      {hairStyle === 3 && (
        <path
          d="M23,44 Q20,76 28,92 L72,92 Q80,76 77,44 Q74,16 50,16 Q26,16 23,44 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 6 && <circle cx="50" cy="42" r="32" fill={hairColor} />}
      {hairStyle === 4 && (
        <path
          d="M24,42 Q23,66 32,74 L68,74 Q77,66 76,42 Q74,18 50,18 Q26,18 24,42 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 7 && <circle cx="50" cy="14" r="10" fill={hairColor} />}

      {/* Neck & Racing Suit Shoulders */}
      <rect x="42" y="69" width="16" height="16" rx="4" fill={skin} />
      <path
        d="M14,100 Q18,77 38,76 L62,76 Q82,77 86,100 Z"
        fill={teamPrimary}
        stroke="#090a0f"
        strokeWidth="2"
      />
      {/* Suit racing stripe & collar */}
      <path d="M40,76 L50,90 L60,76" fill="none" stroke={teamAccent} strokeWidth="3.5" />
      <line x1="50" y1="88" x2="50" y2="100" stroke={teamAccent} strokeWidth="2.5" />

      {/* Ears */}
      <circle cx={50 - jawRx} cy="51" r="5" fill={skin} />
      <circle cx={50 + jawRx} cy="51" r="5" fill={skin} />

      {/* Earrings (gender-free!) */}
      {(accessory === 5 || hashStep(seed, 12) % 6 === 0) && (
        <>
          <circle cx={50 - jawRx} cy="56" r="2.6" fill="none" stroke="#facc15" strokeWidth="1.6" />
          <circle cx={50 + jawRx} cy="56" r="2.6" fill="none" stroke="#facc15" strokeWidth="1.6" />
        </>
      )}

      {/* Head */}
      <ellipse cx="50" cy="48" rx={jawRx} ry={jawRy} fill={skin} stroke="#090a0f" strokeWidth="1.5" />

      {/* Face Tattoo */}
      {tattoo === 3 && (
        <polyline
          points="61,51 65,54 62,57 66,61"
          fill="none"
          stroke="#1e293b"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
      {tattoo === 4 && (
        <g fill="#0f172a" opacity="0.8">
          <circle cx="34" cy="56" r="1.4" />
          <circle cx="37.5" cy="58" r="1.4" />
          <rect x="33" y="34" width="6" height="2" rx="1" />
        </g>
      )}

      {/* Beard / Stubble (can freely coexist with lipstick!) */}
      {beardStyle === 3 && (
        <path
          d={`M${50 - jawRx + 4},56 Q50,78 ${50 + jawRx - 4},56 Q50,71 ${50 - jawRx + 4},56 Z`}
          fill={hairColor}
          opacity="0.32"
        />
      )}
      {beardStyle === 4 && (
        <path d="M42,63 Q50,76 58,63 L55,73 Q50,77 45,73 Z" fill={hairColor} />
      )}
      {beardStyle === 5 && (
        <path
          d={`M${50 - jawRx + 2},53 Q50,82 ${50 + jawRx - 2},53 L${50 + jawRx - 4},65 Q50,80 ${50 - jawRx + 4},65 Z`}
          fill={hairColor}
        />
      )}

      {/* Eyes */}
      <g>
        {eyeStyle === 0 && (
          <>
            <circle cx="41" cy="47" r="3" fill="#111827" />
            <circle cx="59" cy="47" r="3" fill="#111827" />
            <circle cx="40" cy="46" r="1" fill="#ffffff" />
            <circle cx="58" cy="46" r="1" fill="#ffffff" />
          </>
        )}
        {eyeStyle === 1 && (
          <>
            <ellipse cx="41" cy="47" rx="3.8" ry="2.2" fill="#f8fafc" />
            <ellipse cx="59" cy="47" rx="3.8" ry="2.2" fill="#f8fafc" />
            <circle cx="41" cy="47" r="2" fill="#0f172a" />
            <circle cx="59" cy="47" r="2" fill="#0f172a" />
          </>
        )}
        {eyeStyle === 2 && (
          <>
            <rect x="37" y="45.5" width="7.5" height="3" rx="1.5" fill="#111827" />
            <rect x="55.5" y="45.5" width="7.5" height="3" rx="1.5" fill="#111827" />
          </>
        )}
        {eyeStyle === 3 && (
          <>
            <circle cx="41" cy="47" r="3.2" fill="#111827" />
            <circle cx="59" cy="47" r="3.2" fill="#38bdf8" stroke="#0f172a" strokeWidth="1" />
          </>
        )}
        {/* Eyebrows */}
        <line
          x1="36"
          y1={41 - eyebrowTilt * 1.5}
          x2="46"
          y2={41 + eyebrowTilt * 1.5}
          stroke={hairColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <line
          x1="54"
          y1={41 + eyebrowTilt * 1.5}
          x2="64"
          y2={41 - eyebrowTilt * 1.5}
          stroke={hairColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      {/* Nose */}
      <path d="M50,48 L48,55 L52,55" fill="none" stroke="#000000" strokeOpacity="0.28" strokeWidth="1.6" strokeLinecap="round" />

      {/* Mouth & Optional Lipstick */}
      {lipColor ? (
        <path
          d="M43,62 Q50,67 57,62 Q50,60 43,62 Z"
          fill={lipColor}
          stroke="#090a0f"
          strokeWidth="0.7"
        />
      ) : (
        <path
          d={eyebrowTilt < 0 ? 'M43,63 Q50,60 57,63' : 'M43,61 Q50,66 57,61'}
          fill="none"
          stroke="#27140d"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}

      {/* Permanent Battle Scars / Band-aid from surviving <= 15 HP! */}
      {scars >= 1 && (
        <g>
          <line x1="56" y1="38" x2="64" y2="54" stroke="#991b1b" strokeWidth="2" strokeLinecap="round" />
          <line x1="57" y1="43" x2="61" y2="41" stroke="#fca5a5" strokeWidth="1" />
          <line x1="59" y1="48" x2="63" y2="46" stroke="#fca5a5" strokeWidth="1" />
        </g>
      )}
      {scars >= 2 && (
        <g transform="translate(32 54) rotate(-18)">
          <rect x="0" y="0" width="12" height="5" rx="2" fill="#fde68a" stroke="#92400e" strokeWidth="0.9" />
          <rect x="4" y="0.5" width="4" height="4" fill="#fef3c7" />
        </g>
      )}

      {/* Front Hair Styles */}
      {hairStyle === 1 && (
        <path d="M27,40 Q28,20 50,20 Q72,20 73,40 Q60,30 50,31 Q40,30 27,40 Z" fill={hairColor} />
      )}
      {hairStyle === 2 && (
        <polygon points="44,32 46,8 50,14 54,7 56,32" fill={hairColor} stroke="#090a0f" strokeWidth="1" />
      )}
      {hairStyle === 3 && (
        <path d="M26,40 Q32,19 50,20 Q68,19 74,40 Q58,28 50,30 Q42,28 26,40 Z" fill={hairColor} />
      )}
      {hairStyle === 4 && (
        <path d="M26,38 Q30,20 50,20 Q70,20 74,38 L66,33 L34,33 Z" fill={hairColor} />
      )}
      {hairStyle === 5 && (
        <polygon
          points="27,39 30,22 39,28 45,14 51,26 59,15 64,27 72,22 73,39 60,31 40,31"
          fill={hairColor}
        />
      )}
      {hairStyle === 7 && (
        <path d="M28,38 Q32,21 50,21 Q68,21 72,38 Q56,29 44,29 Z" fill={hairColor} />
      )}
      {hairStyle === 8 && (
        <path d="M27,42 Q26,18 52,18 Q72,18 74,34 Q55,28 36,38 Z" fill={hairColor} />
      )}

      {/* Accessories */}
      {accessory === 3 && (
        <g>
          <rect x="29" y="28" width="42" height="7" rx="3" fill="#27272a" />
          <circle cx="40" cy="31.5" r="5.5" fill="#38bdf8" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="60" cy="31.5" r="5.5" fill="#38bdf8" stroke="#f59e0b" strokeWidth="2" />
        </g>
      )}
      {accessory === 4 && (
        <g>
          <rect x="33" y="42" width="15" height="9" rx="2" fill="#090a0f" stroke={teamAccent} strokeWidth="1.4" />
          <rect x="52" y="42" width="15" height="9" rx="2" fill="#090a0f" stroke={teamAccent} strokeWidth="1.4" />
          <line x1="48" y1="46" x2="52" y2="46" stroke={teamAccent} strokeWidth="1.5" />
        </g>
      )}
      {accessory === 6 && (
        <rect x="27" y="29" width="46" height="6" rx="2" fill={teamAccent} stroke="#090a0f" strokeWidth="1" />
      )}

      {/* Dead Overlay */}
      {!alive && (
        <g opacity="0.85">
          <line x1="12" y1="12" x2="88" y2="88" stroke="#dc2626" strokeWidth="4" strokeOpacity="0.45" />
          <rect x="6" y="78" width="88" height="16" rx="3" fill="#090a0f" fillOpacity="0.82" />
          <text
            x="50"
            y="89.5"
            textAnchor="middle"
            fontFamily="monospace"
            fontWeight="bold"
            fontSize="10"
            fill="#ef4444"
          >
            MEMORIAL
          </text>
        </g>
      )}
    </svg>
  );
};
