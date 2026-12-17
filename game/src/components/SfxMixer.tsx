import { useEffect, useReducer, useState } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, Play, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { effectMix, type Effect } from '../audio/audioMixConfig';
import { sfxEngine } from '../audio/sfxEngine';

const groups: Record<string, Effect[]> = {
  weapons: ['siren', 'missile', 'gun', 'mine', 'explosion', 'bigExplosion', 'bulletHit', 'ricochet', 'nearBullet', 'nearMissile'],
  vehicles: ['engine', 'rivals', 'pack', 'damaged', 'passing'],
  surface: ['tires', 'brake', 'road', 'wind'],
  crashes: ['light', 'medium', 'heavy', 'wall', 'wreck', 'scrape'],
  atmosphere: ['crowd', 'city', 'bonus'],
};

function exportMix() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(effectMix.levels, null, 2)], {type: 'application/json'}));
  a.download = 'mad-earth-mix.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const button = 'cursor-pointer rounded border border-zinc-700 bg-zinc-900 px-2 py-1 hover:border-amber-400 disabled:opacity-30';
export function SfxMixer({muted}: {muted: boolean}) {
  const [open, setOpen] = useState(false);
  const [, refresh] = useReducer(n => n + 1, 0);
  const {t} = useI18n();
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', close, true);
    return () => {
      window.removeEventListener('keydown', close, true);
      effectMix.clearAudition();
    };
  }, [open]);

  return <>
    <button title={t('mix.title')} aria-expanded={open} onClick={() => setOpen(!open)}
      className="p-1.5 rounded border cursor-pointer bg-zinc-900 border-zinc-700 text-amber-400 hover:bg-zinc-800">
      <SlidersHorizontal size={14}/>
    </button>
    {open && createPortal(
      <section role="dialog" aria-label={t('mix.title')} onKeyDown={e => e.stopPropagation()}
        className="fixed top-16 right-3 z-[200] flex max-h-[calc(100dvh-5rem)] w-[min(435px,95vw)] flex-col rounded-xl border border-zinc-700 bg-zinc-950/95 text-zinc-100 shadow-2xl text-xs backdrop-blur">
        <header className="p-3 border-b border-zinc-800">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider">
            <SlidersHorizontal className="text-amber-400" size={16}/>{t('mix.title')}
            <button className={button+' ml-auto'} title={t('mix.close')} onClick={() => setOpen(false)}><X size={14}/></button>
          </div>
          <p className={muted ? 'text-amber-400 mt-2' : 'text-zinc-400 mt-2'}>{t(muted ? 'mix.muted' : 'mix.saved')}</p>
        </header>
        <div className="overflow-y-auto overscroll-contain px-3 pb-3">
          {Object.entries(groups).map(([group, ids]) => <div key={group}>
            <h3 className="mt-4 mb-1 text-[10px] font-bold uppercase tracking-widest text-amber-400">{t('mix.'+group)}</h3>
            {ids.map(id => {
              const label = t('mix.'+id);
              const pct = Math.round(effectMix.levels[id]*100);
              const solo = effectMix.solo === id, off = effectMix.muted.has(id);
              return <div key={id} className="flex items-center gap-1.5 py-1 border-b border-zinc-800/80">
                <label className="w-[32%]" htmlFor={'mix-'+id}>{label}</label>
                <input id={'mix-'+id} type="range" min={0} max={150} value={pct} aria-valuetext={pct+'%'}
                  className="flex-1 min-w-0 accent-amber-400 cursor-pointer"
                  onChange={e => {effectMix.set(id, e.target.valueAsNumber/100); refresh();}}/>
                <span className="w-9 font-mono text-right">{pct}%</span>
                <button title={t('mix.listen')+' · '+label} className={button} disabled={muted || !effectMix.gain(id)}
                  onClick={() => sfxEngine.preview(id)}><Play size={12}/></button>
                <button title={t('mix.isolate')+' · '+label} aria-pressed={solo} className={button+' aria-pressed:text-amber-300 aria-pressed:border-amber-400'}
                  onClick={() => {effectMix.toggleSolo(id); refresh();}}>S</button>
                <button title={t('mix.mute')+' · '+label} aria-pressed={off} className={button+' aria-pressed:text-red-400 aria-pressed:border-red-400'}
                  onClick={() => {effectMix.toggleMute(id); refresh();}}>M</button>
              </div>;
            })}
          </div>)}
        </div>
        <footer className="flex justify-between gap-2 p-3 border-t border-zinc-800">
          <button className={button} onClick={() => {effectMix.clearAudition(true); refresh();}}>{t('mix.reset')}</button>
          <button className={button+' text-amber-400'} onClick={exportMix}>{t('mix.export')}</button>
        </footer>
      </section>, document.body)}
  </>;
}
