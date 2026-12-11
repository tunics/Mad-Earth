import React, { useState } from 'react';
import { Award, Crown, HelpCircle, Lock, Skull, Sparkles, Trophy, X } from 'lucide-react';
import { TRAITS } from '../../sim/data';
import {
  calculateHumanPrice,
  getHumanFameFloor,
  getMalnutritionMeta,
  getMechanicTier,
  getTitleMechanicalSummary,
} from '../../sim/careerEngine';
import { SKILL_TOOLTIPS, type AnySkillKey } from '../../sim/skillDescriptions';
import type { CareerState, WorldHumanRecord } from '../../sim/careerTypes';
import { HumanPortrait } from '../HumanPortrait';

interface HumanDossierModalProps {
  human: WorldHumanRecord;
  career: CareerState;
  onClose: () => void;
}

const ORDERED_SKILLS: Array<{ key: AnySkillKey; barColor: string }> = [
  { key: 'velocidade', barColor: 'bg-orange-400' },
  { key: 'curvas', barColor: 'bg-cyan-400' },
  { key: 'precisao', barColor: 'bg-sky-400' },
  { key: 'estamina', barColor: 'bg-emerald-400' },
  { key: 'ataque', barColor: 'bg-red-500' },
  { key: 'sobrevivencia', barColor: 'bg-lime-400' },
  { key: 'carisma', barColor: 'bg-purple-400' },
  { key: 'sorte', barColor: 'bg-yellow-400' },
  { key: 'fama', barColor: 'bg-cyan-300' },
  { key: 'mecanica', barColor: 'bg-amber-400' },
];

export const HumanDossierModal: React.FC<HumanDossierModalProps> = ({ human, career, onClose }) => {
  const [selectedSkill, setSelectedSkill] = useState<AnySkillKey>('velocidade');

  const team = human.currentTeamId
    ? career.teams.find((t) => t.teamId === human.currentTeamId) ?? null
    : null;
  const traitDef = TRAITS[human.profile.trait];
  const marketPrice = calculateHumanPrice(human);
  const mechTier = getMechanicTier(human.mecanica);
  const activeSkillInfo = SKILL_TOOLTIPS[selectedSkill];

  const roleLabel =
    human.role === 'driver'
      ? '🏎️ Piloto Titular'
      : human.role === 'mechanic'
        ? '🔧 Mecânico Dedicado'
        : human.role === 'driver_mechanic'
          ? '🚨 Piloto + Mecânico (Emerg.)'
          : human.role === 'reserve'
            ? '🪑 Reserva'
            : human.alive
              ? '🧾 Agente Livre'
              : '☠ Memorial';

  const getVal = (k: AnySkillKey) =>
    k === 'mecanica' ? human.mecanica : human.profile.skills[k];

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 font-mono"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0c0e17] border-2 border-cyan-500/60 shadow-[0_0_50px_rgba(6,182,212,0.22)] p-4 sm:p-6 space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-4 min-w-0">
            <HumanPortrait
              seed={human.portraitSeed}
              teamPrimary={team?.primaryColor ?? human.profile.primaryColor}
              teamAccent={team?.accentColor ?? human.profile.accentColor}
              scars={human.scars}
              alive={human.alive}
              hasTitle={Boolean(human.profile.earnedTitle)}
              size={92}
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded font-black text-[10px]"
                  style={{
                    backgroundColor: `${team?.primaryColor ?? '#334155'}28`,
                    border: `1px solid ${team?.primaryColor ?? '#475569'}`,
                    color: '#fff',
                  }}
                >
                  {team ? `${team.hudName} (${team.code})` : 'AGENTE LIVRE'}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 text-[10px] font-bold">
                  {roleLabel}
                </span>
                {human.profile.earnedTitle && (
                  <span className="px-2 py-0.5 rounded bg-yellow-400/20 border border-yellow-400/70 text-yellow-200 text-[10px] font-black flex items-center gap-1">
                    <Crown className="w-3 h-3" /> &quot;{human.profile.earnedTitle}&quot;
                  </span>
                )}
                {(() => {
                  const malMeta = getMalnutritionMeta(human.malnutritionStage ?? 0);
                  return malMeta ? (
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-black ${malMeta.colorClass}`}
                      title={malMeta.desc}
                    >
                      {malMeta.shortBadge} ({human.cheapRationRaces} corr. lixo)
                    </span>
                  ) : null;
                })()}
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-white truncate">
                {human.profile.name}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-zinc-300">
                <span>
                  Idade: <strong className="text-white">{human.age} anos</strong>
                </span>
                <span>•</span>
                <span>
                  PP: <strong className="text-orange-300">{human.pp}</strong>
                </span>
                <span>•</span>
                <span>
                  Mecânica: <strong className="text-amber-300">{human.mecanica} (Tier {mechTier})</strong>
                </span>
                <span>•</span>
                <span>
                  Passe Est.: <strong className="text-emerald-400">₵{marketPrice.toLocaleString('pt-BR')}</strong>
                </span>
                {human.scars > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-red-300">🩹 {human.scars} cicatriz(es)</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-400/50 text-orange-200 text-[10px] font-bold">
                  {human.profile.trait} ({human.profile.rarity})
                </span>
                {human.profile.temporaryTrait && (
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/50 text-purple-200 text-[10px] font-bold">
                    +{human.profile.temporaryTrait} ({human.profile.temporaryTraitRaces} corr.)
                  </span>
                )}
                {human.championshipSeasons.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-yellow-500/20 border border-yellow-400/70 text-yellow-300 text-[10px] font-black flex items-center gap-1">
                    <Trophy className="w-3 h-3" /> Campeão: T{human.championshipSeasons.join(', T')}
                  </span>
                )}
                {human.exPlayerDriver && !team?.isPlayer && (
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-[10px]">
                    ★ Ex-Sua Equipe
                  </span>
                )}
              </div>

              {(() => {
                const titleSummary = getTitleMechanicalSummary(human);
                const floor = getHumanFameFloor(human);
                if (!titleSummary && floor === 0) return null;
                return (
                  <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-yellow-950/35 border border-yellow-500/40 text-[10px] text-yellow-200 space-y-0.5">
                    <div className="font-bold">{titleSummary}</div>
                    {human.earnedTitleHistory && human.earnedTitleHistory.length > 0 && (
                      <div className="text-zinc-400">
                        Apelidos anteriores: {human.earnedTitleHistory.map((t) => `"${t}"`).join(', ')}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer shrink-0"
            title="Fechar Dossiê"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Death Banner if dead */}
        {!human.alive && (
          <div className="p-3 rounded-xl bg-red-950/50 border border-red-600/60 text-red-200 flex items-center gap-2.5">
            <Skull className="w-5 h-5 text-red-400 shrink-0" />
            <div>
              <div className="font-black uppercase text-[11px] text-red-300">
                MEMORIAL — MORTO NA TEMPORADA {human.deathSeason ?? '?'}
                {human.deathRace ? ` • ETAPA ${human.deathRace}` : ''}
              </div>
              <div className="text-xs">Causa: {human.deathCause ?? 'Combate fatal na pista'}</div>
            </div>
          </div>
        )}

        {/* Trait AI Behavior + Perks */}
        <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
          <div className="text-[11px] text-zinc-200">
            <strong className="text-orange-300">Personalidade ({human.profile.trait}):</strong>{' '}
            {traitDef.ai.description}
          </div>
          {human.profile.perks.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {human.profile.perks.map((perk) => (
                <span
                  key={perk}
                  className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> {perk}
                </span>
              ))}
            </div>
          )}
          {human.killedPlayerDrivers.length > 0 && (
            <div className="text-[11px] text-red-300 font-bold pt-0.5">
              ⚔ Rival Algoz: eliminou {human.killedPlayerDrivers.join(', ')} da sua equipe!
            </div>
          )}
        </div>

        {/* Career Records Grid (Best Position, Championships, Podiums, Wins, Kills, Audience...) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-zinc-950 border border-yellow-500/40">
            <div className="text-[9px] text-zinc-500 uppercase">CAMPEONATOS</div>
            <div className="text-lg font-black text-yellow-300 flex items-center justify-center gap-1">
              <Award className="w-4 h-4" /> {human.championshipSeasons.length}
            </div>
            <div className="text-[9px] text-zinc-400">
              {human.championshipSeasons.length > 0
                ? `T${human.championshipSeasons.join(', T')}`
                : 'Nenhum ainda'}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-zinc-950 border border-cyan-500/40">
            <div className="text-[9px] text-zinc-500 uppercase">MELHOR POSIÇÃO</div>
            <div className="text-lg font-black text-cyan-300">
              {human.bestPosition !== null ? `${human.bestPosition}º` : '—'}
            </div>
            <div className="text-[9px] text-zinc-400">{human.races} corrida(s)</div>
          </div>
          <div className="p-2.5 rounded-xl bg-zinc-950 border border-emerald-500/40">
            <div className="text-[9px] text-zinc-500 uppercase">VITÓRIAS / PÓDIOS</div>
            <div className="text-lg font-black text-emerald-300">
              {human.wins}V <span className="text-zinc-500">/</span> {human.podiums}P
            </div>
            <div className="text-[9px] text-zinc-400">
              Temp. atual: {human.seasonPoints} pts
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-zinc-950 border border-red-500/40">
            <div className="text-[9px] text-zinc-500 uppercase">KILLS / FAMOSOS</div>
            <div className="text-lg font-black text-red-400">
              {human.kills}K <span className="text-xs text-amber-300">({human.famousKills}★)</span>
            </div>
            <div className="text-[9px] text-zinc-400">Dano: {human.damageDealt.toLocaleString('pt-BR')}</div>
          </div>
          <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
            <div className="text-[9px] text-zinc-500 uppercase">AUDIÊNCIA TOTAL</div>
            <div className="text-sm font-black text-cyan-300">{human.totalAudience.toLocaleString('pt-BR')}M</div>
          </div>
          <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
            <div className="text-[9px] text-zinc-500 uppercase">SALVAMENTOS SORTE</div>
            <div className="text-sm font-black text-yellow-300">{human.luckySaves}x</div>
          </div>
          <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
            <div className="text-[9px] text-zinc-500 uppercase">QUASE-MORTES / DRIFT</div>
            <div className="text-sm font-black text-purple-300">
              {human.nearDeaths}x • {human.driftTime.toFixed(0)}s
            </div>
          </div>
          <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
            <div className="text-[9px] text-zinc-500 uppercase">DESVIOS / TEMPS</div>
            <div className="text-sm font-black text-zinc-200">
              {human.evadedHazards} • {human.profile.seasonsSurvived}T vivas
            </div>
          </div>
        </div>

        {/* All 10 Skills Interactive Grid + Live Description Box */}
        <div className="p-4 rounded-xl bg-[#10131e] border border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-black uppercase text-white flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-cyan-400" /> ATRIBUTOS COMPLETOS (PASSE O MOUSE OU CLIQUE PARA VER O EFEITO)
            </div>
            {human.pendingXp > 0 && (
              <span className="px-2 py-0.5 rounded bg-yellow-400/20 border border-yellow-400/60 text-yellow-300 text-[10px] font-bold">
                +{human.pendingXp} XP pendente
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ORDERED_SKILLS.map(({ key, barColor }) => {
              const info = SKILL_TOOLTIPS[key];
              const val = getVal(key);
              const isSelected = selectedSkill === key;
              return (
                <button
                  key={key}
                  type="button"
                  onMouseEnter={() => setSelectedSkill(key)}
                  onClick={() => setSelectedSkill(key)}
                  className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-950/35 border-cyan-400/70'
                      : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className={`font-bold flex items-center gap-1 ${info.accentClass}`}>
                      {info.shortLabel}
                      <span className="text-zinc-300 font-normal">{info.name.split(' (')[0]}</span>
                      {!info.trainable && <Lock className="w-2.5 h-2.5 text-zinc-500" />}
                    </span>
                    <span className="font-black text-white">
                      {val}
                      {key === 'sorte' && human.profile.tempLuckBoost > 0 && (
                        <span className="text-yellow-300 ml-1">(+{human.profile.tempLuckBoost})</span>
                      )}
                      <span className="text-zinc-500 font-normal">/100</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                    <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, val)}%` }} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Skill Explanation Panel */}
          <div className="p-3 rounded-lg bg-zinc-950 border border-cyan-500/40 space-y-1">
            <div className={`text-[11px] font-black uppercase ${activeSkillInfo.accentClass}`}>
              ℹ️ {activeSkillInfo.shortLabel} — {activeSkillInfo.name}
            </div>
            <div className="text-[11px] text-zinc-200">{activeSkillInfo.summary}</div>
            <ul className="text-[10px] text-zinc-400 space-y-0.5 pt-0.5">
              {activeSkillInfo.effects.map((ef, i) => (
                <li key={i}>• {ef}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Teams, Cars & Chronological History */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2 text-[11px]">
            <div>
              <div className="text-[10px] text-zinc-500 uppercase font-bold">Equipes que defendeu:</div>
              <div className="text-cyan-300 font-bold mt-0.5">
                {human.teamsRacedFor.length > 0 ? human.teamsRacedFor.join(' → ') : 'Nenhuma ainda'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500 uppercase font-bold">Carros pilotados:</div>
              <div className="text-orange-300 font-bold mt-0.5">
                {human.carsDriven.length > 0 ? human.carsDriven.join(' • ') : 'Nenhum ainda'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500 uppercase font-bold">Estreia no universo:</div>
              <div className="text-zinc-300 mt-0.5">Temporada {human.bornSeason}</div>
            </div>
          </div>

          <div className="md:col-span-7 p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
            <div className="text-[10px] text-zinc-500 uppercase font-bold">
              Histórico Cronológico ({human.history.length} registros):
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] text-zinc-300">
              {[...human.history].reverse().map((line, idx) => (
                <div key={idx} className="px-2 py-1 rounded bg-[#0c0e17] border-l-2 border-zinc-700">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
