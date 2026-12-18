import { useEffect, useReducer, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, MicOff, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { configure, settings, type Settings } from '../audio/voicePlayer';
import type { Line } from '../audio/voiceManifest';

export const button =
  'rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 hover:border-amber-500 cursor-pointer disabled:opacity-40 disabled:cursor-default';
export function Subtitle({ line }: { line: Line }) {
  const pt = useI18n().locale === 'pt-BR';
  if (!settings.captions) return null;
  const host = line.speaker === 'narrator';
  return (
    <aside
      role="status"
      className="fixed z-[120] bottom-[12%] left-1/2 -translate-x-1/2 w-fit max-w-[48vw] pointer-events-none text-center rounded-md border border-amber-700/70 bg-zinc-950/95 shadow-xl px-5 py-2"
    >
      <b className="font-mono tracking-[.16em] text-[10px] text-amber-400 uppercase">
        GBN / {host ? (pt ? 'Narrador' : 'Announcer') : pt ? 'Comentarista' : 'Analyst'}
      </b>
      <div className="text-sm text-amber-100 font-semibold">{line.text}</div>
    </aside>
  );
}
export function VoiceSettings() {
  const pt = useI18n().locale === 'pt-BR';
  const [, update] = useReducer((n) => n + 1, 0);
  function set(change: Partial<Settings>) {
    configure(change);
    update();
  }
  const knobs = {
    narrator: pt ? 'Narrador' : 'Announcer',
    commentator: pt ? 'Comentarista' : 'Analyst',
    robot: pt ? 'Efeito robótico do comentarista' : 'Commentator robot effect',
    musicCut: pt ? 'Redução da música' : 'Music ducking',
    engineCut: pt ? 'Redução dos motores' : 'Engine ducking',
  };
  return (
    <div className="text-xs text-zinc-200 space-y-3 normal-case font-sans">
      {(['enabled', 'captions', 'puck', 'whisper'] as const).map((k, i) => (
        <label key={k} className="flex items-center gap-2">
          <input
            className="accent-amber-400"
            type="checkbox"
            checked={settings[k]}
            onChange={(e) => set({ [k]: e.target.checked })}
          />
          {
            (pt
              ? [
                  'Cabine ativa',
                  'Legendas',
                  'Preferir Puck quando disponível',
                  'Algenib meio-sussurro quando disponível',
                ]
              : [
                  'Broadcast on',
                  'Subtitles',
                  'Prefer Puck when available',
                  'Prefer breathy Algenib when available',
                ])[i]
          }
        </label>
      ))}
      <label className="flex justify-between items-center">
        {pt ? 'Frequência' : 'Frequency'}
        <select
          className="bg-zinc-900 p-1 rounded"
          value={settings.frequency}
          onChange={(e) => set({ frequency: +e.target.value })}
        >
          {(pt ? ['Baixa', 'Normal', 'Alta'] : ['Low', 'Normal', 'High']).map((v, i) => (
            <option key={v} value={i}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {(Object.keys(knobs) as (keyof typeof knobs)[]).map((k) => (
        <label className="block" key={k}>
          <span className="float-right text-amber-400 font-mono">{Math.round(settings[k] * 100)}%</span>
          {knobs[k]}
          <input
            type="range"
            className="block accent-amber-400 w-full"
            min={0}
            max={100}
            value={Math.round(settings[k] * 100)}
            onChange={(e) => set({ [k]: +e.target.value / 100 })}
          />
        </label>
      ))}
    </div>
  );
}
export function BoothControls() {
  const [open, toggle] = useState(false);
  const title = useI18n().locale === 'pt-BR' ? 'Cabine de transmissão' : 'Broadcast booth';
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  return (
    <>
      <button
        title={title}
        aria-expanded={open}
        className="p-1.5 bg-zinc-900 text-amber-400 rounded cursor-pointer border border-zinc-700"
        onClick={() => toggle(!open)}
      >
        {settings.enabled ? <Mic size={14} /> : <MicOff size={14} />}
      </button>
      {open &&
        createPortal(
          <section
            role="dialog"
            aria-label={title}
            onKeyDown={(e) => e.stopPropagation()}
            className="fixed top-16 right-3 z-[210] p-4 w-72 max-h-[80vh] overflow-auto bg-zinc-950/95 border border-zinc-700 shadow-xl rounded-lg"
          >
            <div className="flex justify-between text-sm font-bold text-amber-400 mb-4">
              {title}
              <button aria-label="×" className="cursor-pointer" onClick={() => toggle(false)}>
                <X size={16} />
              </button>
            </div>
            <VoiceSettings />
          </section>,
          document.body,
        )}
    </>
  );
}
