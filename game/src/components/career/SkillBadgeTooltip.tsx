import React, { useState } from 'react';
import { SKILL_TOOLTIPS, type AnySkillKey } from '../../sim/skillDescriptions';

interface SkillTooltipWrapProps {
  skill: AnySkillKey;
  children: React.ReactNode;
  className?: string;
  align?: 'left' | 'right' | 'center';
  /** If true, clicking also pins/toggles the tooltip (ideal for non-button stat cells). */
  toggleOnClick?: boolean;
}

export const SkillTooltipWrap: React.FC<SkillTooltipWrapProps> = ({
  skill,
  children,
  className = '',
  align = 'left',
  toggleOnClick = false,
}) => {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const info = SKILL_TOOLTIPS[skill];
  const open = hovered || pinned;

  const posClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  return (
    <div
      className={`relative ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPinned(false);
      }}
      onClick={toggleOnClick ? () => setPinned((p) => !p) : undefined}
    >
      {children}
      {open && (
        <div
          className={`pointer-events-none absolute bottom-full mb-1.5 ${posClass} z-[70] w-64 p-2.5 rounded-xl bg-[#0c0e17]/98 border border-cyan-400/60 shadow-[0_8px_28px_rgba(0,0,0,0.85)] font-mono text-left`}
        >
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-zinc-800">
            <span className={`text-[11px] font-black uppercase ${info.accentClass}`}>
              {info.shortLabel} • {info.name}
            </span>
            {!info.trainable && (
              <span className="text-[9px] px-1 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-400 whitespace-nowrap shrink-0">
                NÃO-XP
              </span>
            )}
          </div>
          <div className="text-[10px] text-zinc-200 mt-1 leading-snug font-semibold">
            {info.summary}
          </div>
          <ul className="mt-1.5 space-y-1 text-[10px] text-zinc-400 leading-snug">
            {info.effects.map((ef, i) => (
              <li key={i}>• {ef}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
