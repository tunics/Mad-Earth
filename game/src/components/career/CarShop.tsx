import { musicEngine } from '../../audio/musicEngine';
import { t, useI18n } from '../../i18n';
import { BALANCE_CONFIG } from '../../sim/balanceConfig';
import { BLOCKS, MODELS, MODEL_IDS, engineParts, modelSpec } from '../../sim/carCatalog';
import type { GarageCar } from '../../sim/careerTypes';
import type { CarModelId } from '../../sim/types';

export type ChooseModel = (carId: string, id: CarModelId) => void;

function motorName(id: CarModelId, level = 0, parts?: GarageCar['engineOverrides']) {
  const p = engineParts(id, level, parts);
  const aspiration = p.supercharger ? 'Super' : p.turbo === 'none' ? t('garage.na')
    : p.turbo === 'twin' ? 'Twin Turbo' : 'Turbo';
  return BLOCKS[p.block].label + ' ' + aspiration;
}

export function GarageModel({ car, choose }: { car: GarageCar; choose: ChooseModel }) {
  useI18n();
  const spec = modelSpec(car.modelId);
  return <div className="my-1 text-[11px] font-mono text-cyan-300">
    {motorName(car.modelId, car.upgrades.engine, car.engineOverrides)} · {spec.shortLabel} · {t('garage.engine')} {car.upgrades.engine}/3
    {car.legacyModelChoice && <div className="mt-2 text-amber-300">
      <p>{t('garage.legacy')}</p>
      <div className="flex flex-wrap gap-1 mt-1">
        {MODEL_IDS.filter(id => MODELS[id].archetype === car.archetype).map(id =>
          <button key={id} className="rounded border border-amber-500/60 p-1.5 hover:bg-amber-950"
            onClick={() => choose(car.id, id)}>{MODELS[id].name} · {modelSpec(id).topSpeedKmh} km/h</button>)}
      </div>
    </div>}
  </div>;
}

export function CarShop({ cash, full, buy, compact = false }: {
  cash: number; full: boolean; buy: (id: CarModelId) => void; compact?: boolean;
}) {
  const { locale } = useI18n();
  return <div className={'grid gap-2 font-mono text-xs ' + (compact
    ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5')}>
    {MODEL_IDS.map(id => {
      const model = MODELS[id], spec = modelSpec(id);
      const price = BALANCE_CONFIG.cars.basePrices[spec.id];
      return <button key={id} disabled={full || cash < price}
        className="group flex flex-col gap-1 rounded-xl bg-zinc-950 p-3 text-left border border-zinc-800 hover:enabled:border-orange-500 disabled:opacity-50"
        onClick={() => { musicEngine.playCashRegister(); buy(id); }}>
        <span className="text-[10px] tracking-wide text-orange-400">{spec.shortLabel}</span>
        <strong className="text-white text-sm">{model.name}</strong>
        <span className="text-cyan-300">{motorName(id)}</span>
        <span className="text-zinc-300">{spec.topSpeedKmh} km/h · {spec.maxHp} HP</span>
        <span className="text-zinc-300">{t('garage.grip')} {spec.grip.toLocaleString(locale, {minimumFractionDigits: 3})}</span>
        {!compact && <span className="text-zinc-400">{spec.defense} DEF · {spec.styleMultiplier.toLocaleString(locale)}× {t('garage.audience')}<br/>
          {spec.bullets}b · {spec.mines}M · {spec.missiles} 🚀</span>}
        <span className="mt-auto pt-2 font-bold text-emerald-400">
          {full ? t('garage.full') : t('garage.buy')} · ₵{price.toLocaleString(locale)}
        </span>
      </button>;
    })}
  </div>;
}
