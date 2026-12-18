import { titleForm,titleKey } from '../../sim/titleForms';
import type {DriverProfile} from '../../sim/types';
import React, { useState } from 'react';
import { Crown, Sparkles } from 'lucide-react';
import type { PendingTitleChoice } from '../../sim/seasonEngine';
import { musicEngine } from '../../audio/musicEngine';

interface TitlePickerCardProps {
  profile?:DriverProfile;
  pending: PendingTitleChoice;
  usedTitles: string[];
  onPickTitle: (humanId: string, title: string) => void;
}

export const TitlePickerCard: React.FC<TitlePickerCardProps> = ({
  profile, pending,
  usedTitles,
  onPickTitle,
}) => {
  const [customInput, setCustomInput] = useState('');
  const cleanedCustom = customInput.trim().replace(/^["']+|["']+$/g, '').slice(0, 26);
  const alreadyTaken =
    cleanedCustom.length > 0 &&
    usedTitles.some((t) => t.toLowerCase() === titleKey(cleanedCustom).toLowerCase());
  const canUseCustom = cleanedCustom.length >= 2 && !alreadyTaken;
  const isLegend = pending.category === 'legend';

  return (
    <div
      className={`p-4 rounded-xl border-2 space-y-3 font-mono ${
        isLegend
          ? 'bg-gradient-to-r from-amber-950/90 via-purple-950/80 to-zinc-950 border-yellow-300 shadow-[0_0_30px_rgba(250,204,21,0.35)]'
          : 'bg-gradient-to-r from-yellow-950/75 via-amber-950/60 to-zinc-950 border-yellow-400/70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-yellow-300 font-black uppercase">
          {isLegend ? <Sparkles className="w-4 h-4 animate-pulse" /> : <Crown className="w-4 h-4" />}
          {pending.isPromotion
            ? `PROMOÇÃO DE TÍTULO — ${pending.driverName}`
            : `TÍTULO ÚNICO MERECIDO — ${pending.driverName}`}
        </div>
        <span className="px-2 py-0.5 rounded bg-yellow-400/20 border border-yellow-400/60 text-yellow-200 text-[10px] font-black">
          {pending.categoryLabel}
        </span>
      </div>

      <div className="text-xs text-zinc-200">
        <strong>{pending.reason}</strong> — Escolha um epíteto único (nunca mais se repetirá no universo!) ou digite o seu próprio apelido:
      </div>

      {/* 5 Curated Unique Catalog Options */}
      <div className="flex flex-wrap gap-2">
        {pending.options.map((title) => (
          <button
            key={title}
            onClick={() => {
              musicEngine.playMenuConfirm();
              onPickTitle(pending.driverId, title);
            }}
            className="px-3 py-1.5 rounded-lg bg-yellow-400/20 hover:bg-yellow-400 hover:text-black border border-yellow-400 text-yellow-200 font-black text-xs cursor-pointer transition-colors"
          >
            &quot;{titleForm(title,profile)}&quot;
          </button>
        ))}

        {pending.isPromotion && pending.existingTitle && (
          <button
            onClick={() => {
              musicEngine.playMenuBlip();
              onPickTitle(pending.driverId, '__KEEP_EXISTING__');
            }}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-cyan-500/60 text-cyan-200 font-bold text-xs cursor-pointer"
          >
            Manter &quot;{titleForm(pending.existingTitle,profile)}&quot; (receber Coroa &amp; Piso de Fama!)
          </button>
        )}
      </div>

      {/* Optional Custom Nickname Input */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-yellow-500/25">
        <input
          type="text"
          value={customInput}
          maxLength={26}
          onChange={(e) => setCustomInput(e.target.value)}
          placeholder="Ou digite um apelido único (ex: Rei da Sarjeta)..."
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 focus:border-yellow-400 text-xs text-white outline-none"
        />
        <button
          onClick={() => {
            if (!canUseCustom) return;
            musicEngine.playMenuConfirm();
            onPickTitle(pending.driverId, cleanedCustom);
            setCustomInput('');
          }}
          disabled={!canUseCustom}
          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase text-[11px] cursor-pointer"
        >
          Confirmar Apelido
        </button>
        {alreadyTaken && (
          <span className="text-[10px] text-red-400 font-bold">
            Esse apelido já pertence a outro humano no universo!
          </span>
        )}
      </div>
    </div>
  );
};
