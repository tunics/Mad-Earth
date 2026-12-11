import React, { useState } from 'react';
import {
  AlertTriangle,
  Bed,
  Briefcase,
  Car,
  CheckCircle2,
  Coins,
  Gavel,
  Handshake,
  Lock,
  Play,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  BALANCE_CONFIG,
  type FacilityKey,
  type RationLevelId,
  type UpgradeKey,
} from '../../sim/balanceConfig';
import { CAR_ARCHETYPES } from '../../sim/data';
import { NPC_ALIENS } from '../../sim/aliensData';
import { SPONSOR_BRANDS, evaluateSponsorContractGoal } from '../../sim/sponsors';
import {
  calculateHumanSellPrice,
  canPlayerSignSponsorBrand,
  canPlayerStartSeason,
  getCarRepairCost,
  getEffectiveSponsorSigningBonus,
  getFacilityDowngradeCost,
  getHousingDowngradeCost,
  getMalnutritionMeta,
  getMechanicTier,
  getPlayerTeam,
  getTeamChiefMechanic,
  getTeamHumans,
  getTeamHumanSlotLimit,
} from '../../sim/careerEngine';
import type { CareerState, HumanRole, WorldHumanRecord } from '../../sim/careerTypes';
import type { CarArchetypeId } from '../../sim/types';
import { musicEngine } from '../../audio/musicEngine';
import { AlienPortrait } from '../AlienPortrait';
import { HumanPortrait } from '../HumanPortrait';
import { LiveAuctionPanel } from './LiveAuctionPanel';
import { SkillTooltipWrap } from './SkillBadgeTooltip';
import type { AnySkillKey } from '../../sim/skillDescriptions';

interface OpeningAndMarketViewProps {
  career: CareerState;
  onBid: (increment: number) => void;
  onTickAiAuction: () => { didBid: boolean; allAiPassed: boolean };
  onCloseAuctionLot: () => void;
  onFastForwardAuctionLot: () => void;
  onStartPlayerAuction: (humanId: string, askMultiplier: 0.8 | 1.0 | 1.2) => void;
  onAdvanceAuctionStage: () => void;
  onSkipAuction: () => void;
  onBuyHuman: (humanId: string) => void;
  onSellHuman: (humanId: string) => void;
  onBuyCar: (archetype: CarArchetypeId) => void;
  onSellCar: (carId: string) => void;
  onUnlockSecondSlot: () => void;
  onBuyUpgrade: (carId: string, key: UpgradeKey) => void;
  onRepairCar: (carId: string, targetHp?: number) => void;
  onAssignRole: (humanId: string, role: HumanRole, carId: string | null) => void;
  onUpgradeHousing: () => void;
  onDowngradeHousing: () => void;
  onUpgradeFacility: (key: FacilityKey) => void;
  onDowngradeFacility: (key: FacilityKey) => void;
  onSetRation: (level: RationLevelId) => void;
  onSignSponsor: (brandId: string) => void;
  onCancelSponsor: () => void;
  onBidFranchise?: () => void;
  onPassFranchise?: () => void;
  onSurrenderMafia?: () => void;
  onInspectHuman: (humanId: string) => void;
  onOpenSeasonSummary?: () => void;
  onFinalizeSeasonStart: () => void;
}

type SetupTab = 'market' | 'cars' | 'sponsors' | 'hq';

const ARCH_LIST: CarArchetypeId[] = ['standard', 'interceptor', 'showcar', 'tank'];

export const OpeningAndMarketView: React.FC<OpeningAndMarketViewProps> = ({
  career,
  onBid,
  onTickAiAuction,
  onCloseAuctionLot,
  onFastForwardAuctionLot,
  onStartPlayerAuction,
  onAdvanceAuctionStage,
  onSkipAuction,
  onBuyHuman,
  onSellHuman,
  onBuyCar,
  onSellCar,
  onUnlockSecondSlot,
  onBuyUpgrade,
  onRepairCar,
  onAssignRole,
  onUpgradeHousing,
  onDowngradeHousing,
  onUpgradeFacility,
  onDowngradeFacility,
  onSetRation,
  onSignSponsor,
  onCancelSponsor,
  onBidFranchise,
  onPassFranchise,
  onSurrenderMafia,
  onInspectHuman,
  onOpenSeasonSummary,
  onFinalizeSeasonStart,
}) => {
  const [tab, setTab] = useState<SetupTab>('market');
  const [inspectedHumanId, setInspectedHumanId] = useState<string | null>(null);
  const [marketSort, setMarketSort] = useState<'pp' | 'fama' | 'price' | 'age'>('pp');

  const player = getPlayerTeam(career);
  const myHumans = getTeamHumans(career, player.teamId, true);
  const humanSlotLimit = getTeamHumanSlotLimit(player);
  const rosterFull = myHumans.length >= humanSlotLimit;
  const mech = getTeamChiefMechanic(career, player.teamId);
  const startCheck = canPlayerStartSeason(career);
  const isOpening = career.phase === 'opening_setup';

  const auction = career.auction;

  const directListings = [...career.marketListings]
    .filter((l) => !l.sold && !l.isAuction)
    .sort((a, b) => {
      const ha = career.worldHumans[a.humanId];
      const hb = career.worldHumans[b.humanId];
      if (!ha || !hb) return 0;
      if (marketSort === 'pp') return hb.pp - ha.pp || b.basePrice - a.basePrice;
      if (marketSort === 'fama') return hb.profile.skills.fama - ha.profile.skills.fama || hb.pp - ha.pp;
      if (marketSort === 'price') return a.basePrice - b.basePrice;
      return a.humanId === b.humanId ? 0 : ha.age - hb.age;
    });

  // Sort sponsors: UNLOCKED HIGHEST TIER FIRST, then locked ascending!
  const sortedSponsors = [...SPONSOR_BRANDS].sort((a, b) => {
    const ua = player.fame >= a.minFame ? 1 : 0;
    const ub = player.fame >= b.minFame ? 1 : 0;
    if (ub !== ua) return ub - ua;
    if (ua === 1) return b.tier - a.tier || b.signingBonus - a.signingBonus;
    return a.minFame - b.minFame;
  });
  const inspectedHuman: WorldHumanRecord | null = inspectedHumanId
    ? career.worldHumans[inspectedHumanId] ?? null
    : null;

  const npc =
    tab === 'market'
      ? NPC_ALIENS.auctioneer
      : tab === 'cars'
        ? NPC_ALIENS.carDealer
        : tab === 'hq'
          ? NPC_ALIENS.mafiaBoss
          : NPC_ALIENS.sponsorBroker;

  const npcSpeech =
    tab === 'market'
      ? auction && !auction.finished
        ? 'Leilão ao vivo de 25s! Primeiro o Fenômeno Raro, depois suas ofertas (100% líquido!) e ofertas rivais!'
        : npc.lines[0]
      : tab === 'cars'
        ? player.cars.length === 0
          ? npc.lines[0]
          : npc.lines[2]
        : tab === 'hq'
          ? 'Cortando custos fixos ou apertando a ração? Só lembra: demolição é à vista (20%) e 3 temporadas de ração lixo levam o piloto pra horizontal!'
          : player.sponsor
            ? npc.lines[1]
            : npc.lines[0];

  const availableUpgrades: UpgradeKey[] = isOpening
    ? ['bullets', 'armor', 'style']
    : ['bullets', 'armor', 'style', 'engine', 'chassis', 'ordnance', 'ergonomics'];

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* Offseason Chronicle Banner (Season 2+) */}
      {!isOpening && career.lastOffseasonLog && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-amber-950/50 via-[#141320] to-[#0f1620] border border-yellow-500/45 space-y-2 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-yellow-300 font-black uppercase">
              🏆 FIM DA TEMPORADA {career.lastOffseasonLog.seasonEnded} — JANELA DE PÓS-TEMPORADA (TEMPORADA {career.seasonNumber})
            </div>
            <div className="flex flex-wrap items-center gap-2 text-zinc-300">
              <span>
                Campeão: <strong className="text-yellow-300">{career.lastOffseasonLog.championName ?? 'Nenhum'}</strong> • Equipe:{' '}
                <strong className="text-orange-300">{career.lastOffseasonLog.teamChampionName ?? '-'}</strong>
              </span>
              {career.lastSeasonSummary && onOpenSeasonSummary && (
                <button
                  onClick={() => {
                    musicEngine.playMenuBlip();
                    onOpenSeasonSummary();
                  }}
                  className="px-3 py-1 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/35 border border-yellow-400/70 text-yellow-200 font-black uppercase text-[10px] cursor-pointer"
                >
                  🏆 Ver Resumão da T{career.lastSeasonSummary.seasonNumber}
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-zinc-400">
            <span>🎂 Todos os humanos vivos envelheceram +1 ano.</span>
            <span>🆕 {career.lastOffseasonLog.newRookiesCount} novos humanos entraram na safra.</span>
            {career.lastOffseasonLog.oldAgeDeaths.length > 0 && (
              <span className="text-amber-300">
                🕊 Velhice natural: {career.lastOffseasonLog.oldAgeDeaths.join(', ')}
              </span>
            )}
          </div>
          {career.lastOffseasonLog.bankruptcies.length > 0 && (
            <div className="text-[11px] text-red-300 space-y-0.5">
              {career.lastOffseasonLog.bankruptcies.map((b, i) => (
                <div key={i}>{b}</div>
              ))}
            </div>
          )}
          {career.leagueNews && career.leagueNews.length > 0 && (
            <div className="pt-2 border-t border-yellow-500/25 space-y-1">
              <div className="text-[10px] text-cyan-300 font-bold uppercase">📰 Jornal Galáctico (Últimas dos Rivais):</div>
              <div className="max-h-20 overflow-y-auto space-y-0.5 text-[11px] text-zinc-300">
                {career.leagueNews.slice(0, 6).map((item, i) => (
                  <div key={i}>{item}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Phase 3C — Failed Franchise Buyout Auction (+1 Satellite Team Holding!) */}
      {!isOpening && career.franchiseAuction && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-purple-950/65 via-[#181026] to-[#0f1620] border-2 border-purple-400/65 space-y-2.5 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-purple-300 font-black">
                🏛️ LEILÃO EXTRAORDINÁRIO DE FRANQUIA FALIDA (HOLDING MÁX. +1 FILIAL)
              </div>
              <div className="text-base font-black text-white mt-0.5">
                {career.franchiseAuction.targetTeamName} ({career.franchiseAuction.targetTeamCode})
              </div>
              <div className="text-[11px] text-zinc-300">
                Benefícios da Filial: <strong className="text-emerald-400">+35% de dividendos</strong> por etapa +{' '}
                <strong className="text-cyan-300">Pacto de Não-Agressão</strong> na pista!
              </div>
            </div>

            {!career.franchiseAuction.finished ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="px-3 py-1.5 rounded bg-zinc-950 border border-purple-400/50 text-right">
                  <div className="text-[9px] text-zinc-400">LANCE ATUAL</div>
                  <div className="text-sm font-black text-yellow-300">
                    ₵{career.franchiseAuction.currentBid.toLocaleString('pt-BR')}
                  </div>
                </div>
                {(() => {
                  const nextBid = career.franchiseAuction.highestBidderTeamId
                    ? career.franchiseAuction.currentBid + BALANCE_CONFIG.franchiseBuyout.bidIncrement
                    : career.franchiseAuction.currentBid;
                  const alreadyOwns = career.teams.some((t) => t.parentTeamId === player.teamId);
                  return (
                    <>
                      <button
                        onClick={() => {
                          musicEngine.playCashRegister();
                          onBidFranchise?.();
                        }}
                        disabled={alreadyOwns || career.franchiseAuction.playerPassed || player.cash < nextBid}
                        className="px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase cursor-pointer"
                      >
                        {alreadyOwns
                          ? 'Já possui 1 filial'
                          : `Dar Lance (₵${nextBid.toLocaleString('pt-BR')})`}
                      </button>
                      <button
                        onClick={() => {
                          musicEngine.playMenuBlip();
                          onPassFranchise?.();
                        }}
                        className="px-3 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold cursor-pointer"
                      >
                        Passar
                      </button>
                    </>
                  );
                })()}
              </div>
            ) : (
              <span className="px-3 py-1.5 rounded bg-emerald-950/60 border border-emerald-500/60 text-emerald-300 font-black">
                ✓ LEILÃO ENCERRADO
              </span>
            )}
          </div>

          <div className="max-h-20 overflow-y-auto space-y-0.5 text-[11px] text-zinc-300 bg-zinc-950/70 p-2 rounded border border-purple-500/25">
            {career.franchiseAuction.log.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        </div>
      )}

      {/* Alien Shopkeeper Banner + Readiness Strip */}
      <div className="p-4 rounded-xl bg-[#0e111b] border border-zinc-800 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <AlienPortrait
            seed={npc.portraitSeed}
            skinColor={npc.skinColor}
            accentColor={npc.accentColor}
            mood="smug"
            size={62}
          />
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-orange-400">
              {npc.name} — {npc.title}
            </div>
            <div className="text-sm text-zinc-100 font-medium mt-0.5 italic">
              &quot;{npcSpeech}&quot;
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => {
              musicEngine.playMenuConfirm();
              onFinalizeSeasonStart();
            }}
            disabled={!startCheck.ok}
            className="px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-mono font-black text-xs uppercase flex items-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.35)] cursor-pointer disabled:cursor-not-allowed"
          >
            <Play className="w-4 h-4 fill-current" /> INICIAR TEMPORADA {career.seasonNumber}
          </button>
        </div>
      </div>

      {/* Checklist Bar + Mafia Debt Emergency Strip */}
      {player.cash < 0 && (
        <div
          className={`p-3.5 rounded-xl border-2 flex flex-wrap items-center justify-between gap-3 font-mono text-xs ${
            player.cash <= BALANCE_CONFIG.economy.bankruptcyDebtLimit
              ? 'bg-red-950/75 border-red-500 text-red-100'
              : player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold
                ? 'bg-red-950/45 border-red-500/70 text-red-200'
                : 'bg-amber-950/35 border-amber-500/50 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <AlienPortrait
              seed={NPC_ALIENS.mafiaBoss.portraitSeed}
              skinColor={NPC_ALIENS.mafiaBoss.skinColor}
              accentColor={NPC_ALIENS.mafiaBoss.accentColor}
              mood={player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold ? 'furious' : 'smug'}
              mafiaHat
              size={48}
            />
            <div>
              <div className="font-black uppercase text-[10px] text-red-300">
                🎩 {NPC_ALIENS.mafiaBoss.name} — SINDICATO AGIOTA GALÁCTICO
              </div>
              <div className="text-xs">
                Saldo negativo: <strong>-₵{Math.abs(player.cash).toLocaleString('pt-BR')}</strong> (Limite fatal:{' '}
                <strong>-₵{Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit).toLocaleString('pt-BR')}</strong>)
              </div>
            </div>
          </div>
          {player.cash <= BALANCE_CONFIG.economy.bankruptcyDebtLimit && onSurrenderMafia && (
            <button
              onClick={() => {
                musicEngine.playMenuBlip();
                onSurrenderMafia();
              }}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black uppercase text-[10px] cursor-pointer"
            >
              Não consigo pagar — Chamar Don Kragg-404
            </button>
          )}
        </div>
      )}

      {!startCheck.ok && (
        <div className="px-4 py-2 rounded-lg bg-amber-950/40 border border-amber-500/50 text-amber-200 font-mono text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{startCheck.reason}</span>
        </div>
      )}

      {/* Setup Tabs */}
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
        <button
          onClick={() => {
            musicEngine.playMenuBlip();
            setTab('market');
          }}
          className={`px-4 py-2 rounded-lg border font-bold uppercase flex items-center gap-2 cursor-pointer ${
            tab === 'market'
              ? 'bg-orange-500/20 border-orange-400 text-orange-200'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Gavel className="w-4 h-4" /> 1. Mercado & Leilão ({directListings.length})
        </button>

        <button
          onClick={() => {
            musicEngine.playMenuBlip();
            setTab('cars');
          }}
          className={`px-4 py-2 rounded-lg border font-bold uppercase flex items-center gap-2 cursor-pointer ${
            tab === 'cars'
              ? 'bg-orange-500/20 border-orange-400 text-orange-200'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Car className="w-4 h-4" /> 2. Loja de Carros ({player.cars.length}/{player.carSlots})
        </button>

        <button
          onClick={() => {
            musicEngine.playMenuBlip();
            setTab('sponsors');
          }}
          className={`px-4 py-2 rounded-lg border font-bold uppercase flex items-center gap-2 cursor-pointer ${
            tab === 'sponsors'
              ? 'bg-orange-500/20 border-orange-400 text-orange-200'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Handshake className="w-4 h-4" /> 3. Patrocínio {player.sponsor ? '✅' : '(Opcional/Luvas!)'}
        </button>

        {!isOpening && (
          <button
            onClick={() => {
              musicEngine.playMenuBlip();
              setTab('hq');
            }}
            className={`px-4 py-2 rounded-lg border font-bold uppercase flex items-center gap-2 cursor-pointer ${
              tab === 'hq'
                ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            <Briefcase className="w-4 h-4" /> 4. Sede, Rações & Cortes
          </button>
        )}
      </div>

      {/* ================= TAB 1: MARKET & AUCTION ================= */}
      {tab === 'market' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-4">
            {/* LIVE TIMED 3-PHASE AUCTION PANEL */}
            <LiveAuctionPanel
              career={career}
              onBid={onBid}
              onTickAi={onTickAiAuction}
              onCloseLot={onCloseAuctionLot}
              onFastForwardLot={onFastForwardAuctionLot}
              onStartPlayerAuction={onStartPlayerAuction}
              onAdvanceStage={onAdvanceAuctionStage}
              onSkipAuction={onSkipAuction}
              onInspectHuman={(id) => {
                setInspectedHumanId(id);
                onInspectHuman(id);
              }}
            />

            {/* DIRECT BUY MARKET */}
            <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                <span className="font-black uppercase text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-orange-400" /> MERCADO DIRETO ({directListings.length} disponíveis)
                </span>
                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  <span className="text-zinc-500 mr-1">ORDENAR:</span>
                  {(
                    [
                      ['pp', 'PP ↓'],
                      ['fama', 'Fama ↓'],
                      ['price', 'Preço ↑'],
                      ['age', 'Idade ↑'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      onClick={() => {
                        musicEngine.playMenuBlip();
                        setMarketSort(k);
                      }}
                      className={`px-2 py-0.5 rounded uppercase cursor-pointer ${
                        marketSort === k
                          ? 'bg-orange-500 text-black font-bold'
                          : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {rosterFull && (
                <div className="px-3 py-1.5 rounded bg-amber-950/40 border border-amber-500/50 text-amber-200 font-mono text-[11px]">
                  ⚠️ Elenco cheio ({myHumans.length}/{humanSlotLimit} vagas do Alojamento Nv {player.housingLevel}). Venda um humano ou melhore o Alojamento na Sede!
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {directListings.map((listing) => {
                  const h = career.worldHumans[listing.humanId];
                  if (!h) return null;
                  const canAfford = !rosterFull && player.cash >= listing.basePrice;
                  const isInspected = inspectedHumanId === h.id;
                  return (
                    <div
                      key={h.id}
                      onClick={() => {
                        musicEngine.playMenuBlip();
                        setInspectedHumanId(h.id);
                      }}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isInspected
                          ? 'bg-zinc-800/80 border-cyan-400'
                          : 'bg-zinc-950/90 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <HumanPortrait
                          seed={h.portraitSeed}
                          scars={h.scars}
                          hasTitle={Boolean(h.profile.earnedTitle)}
                          size={50}
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectHuman(h.id);
                          }}
                        />
                        <div className="min-w-0 font-mono">
                          <div className="text-xs font-black text-white truncate">{h.profile.name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] mt-0.5">
                            <span className="px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-300 font-bold">
                              PP {h.pp}
                            </span>
                            <span className="text-cyan-300 font-bold">FAM {h.profile.skills.fama}</span>
                            <span className="text-zinc-400">{h.age}a</span>
                            <span className="text-zinc-400">MEC {h.mecanica}</span>
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5 truncate flex flex-wrap items-center gap-1">
                            <span>{h.profile.trait}</span>
                            {h.pp <= BALANCE_CONFIG.market.vagabondMaxPP && listing.basePrice <= BALANCE_CONFIG.market.vagabondPriceMax && (
                              <span className="px-1 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold">
                                BARATINHO
                              </span>
                            )}
                            {h.exPlayerDriver && <span className="text-cyan-300">★ EX-SEU</span>}
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          musicEngine.playCashRegister();
                          onBuyHuman(h.id);
                        }}
                        disabled={!canAfford}
                        className="px-2.5 py-2 rounded bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-mono font-black text-[11px] shrink-0 cursor-pointer"
                      >
                        ₵{listing.basePrice.toLocaleString('pt-BR')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR: INSPECTOR + MY ROSTER */}
          <div className="lg:col-span-4 space-y-4">
            {/* Inspected Human Dossier */}
            {inspectedHuman && (
              <div className="p-4 rounded-xl bg-[#0d0f17] border border-cyan-500/50 space-y-3 font-mono text-xs">
                <div className="flex items-center gap-3">
                  <HumanPortrait
                    seed={inspectedHuman.portraitSeed}
                    teamPrimary={inspectedHuman.profile.primaryColor}
                    teamAccent={inspectedHuman.profile.accentColor}
                    scars={inspectedHuman.scars}
                    hasTitle={Boolean(inspectedHuman.profile.earnedTitle)}
                    size={64}
                    onClick={() => onInspectHuman(inspectedHuman.id)}
                  />
                  <div>
                    <div className="text-sm font-black text-white">{inspectedHuman.profile.name}</div>
                    <div className="text-[11px] text-zinc-400">
                      {inspectedHuman.age} anos • PP <strong className="text-orange-300">{inspectedHuman.pp}</strong> • {inspectedHuman.profile.trait}
                    </div>
                    <div className="text-[10px] text-cyan-300">
                      {inspectedHuman.races} corridas • {inspectedHuman.wins}V • {inspectedHuman.podiums}P • {inspectedHuman.kills} kills
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {(
                    [
                      ['velocidade', 'VEL', inspectedHuman.profile.skills.velocidade],
                      ['curvas', 'CUR', inspectedHuman.profile.skills.curvas],
                      ['precisao', 'PRE', inspectedHuman.profile.skills.precisao],
                      ['estamina', 'EST', inspectedHuman.profile.skills.estamina],
                      ['ataque', 'ATK', inspectedHuman.profile.skills.ataque],
                      ['sobrevivencia', 'SOB', inspectedHuman.profile.skills.sobrevivencia],
                      ['carisma', 'CAR', inspectedHuman.profile.skills.carisma],
                      ['sorte', 'SOR*', inspectedHuman.profile.skills.sorte],
                      ['fama', 'FAM', inspectedHuman.profile.skills.fama],
                      ['mecanica', 'MEC', inspectedHuman.mecanica],
                    ] as Array<[AnySkillKey, string, number]>
                  ).map(([skKey, lbl, val], idx) => (
                    <SkillTooltipWrap
                      key={lbl}
                      skill={skKey}
                      align={idx % 2 === 1 ? 'right' : 'left'}
                      toggleOnClick
                    >
                      <div className="flex justify-between px-2 py-1 rounded bg-zinc-950 hover:border-cyan-400/60 border border-zinc-800 cursor-help">
                        <span className="text-zinc-400 underline decoration-dotted decoration-zinc-600">{lbl}</span>
                        <span className={lbl === 'SOR*' ? 'text-yellow-300 font-bold' : lbl === 'MEC' ? 'text-orange-300 font-bold' : 'text-white font-bold'}>
                          {val}
                        </span>
                      </div>
                    </SkillTooltipWrap>
                  ))}
                </div>

                <div className="space-y-1 max-h-24 overflow-y-auto text-[10px] text-zinc-400">
                  {inspectedHuman.history.slice(-4).map((line, i) => (
                    <div key={i} className="px-2 py-0.5 rounded bg-zinc-900/70">
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Player Current Roster + Human Slot Cap + Clear Pilot vs Mechanic Labels */}
            <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3 font-mono text-xs">
              <div className="font-black uppercase text-white flex items-center justify-between">
                <span>
                  SEU ELENCO ({myHumans.length}/{humanSlotLimit} SLOTS)
                </span>
                <span className="text-[10px] text-orange-300">Alojamento Nv {player.housingLevel}</span>
              </div>

              {myHumans.length === 0 ? (
                <div className="text-zinc-500 text-[11px] py-3 text-center">
                  Nenhum humano contratado ainda. Compre no mercado ou ganhe no leilão!
                </div>
              ) : (
                <div className="space-y-2">
                  {myHumans.map((h) => {
                    const sellVal = calculateHumanSellPrice(h, player.housingLevel);
                    return (
                      <div key={h.id} className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            onClick={() => setInspectedHumanId(h.id)}
                            className="flex items-center gap-2 min-w-0 cursor-pointer"
                          >
                            <HumanPortrait
                              seed={h.portraitSeed}
                              teamPrimary={player.primaryColor}
                              teamAccent={player.accentColor}
                              scars={h.scars}
                              hasTitle={Boolean(h.profile.earnedTitle)}
                              size={38}
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectHuman(h.id);
                              }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{h.profile.name}</div>
                              <div className="text-[10px] text-zinc-400">
                                PP {h.pp} • MEC {h.mecanica} (T{getMechanicTier(h.mecanica)}) • {h.age}a
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              musicEngine.playCashRegister();
                              onSellHuman(h.id);
                            }}
                            className="px-2 py-1 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-700/50 text-red-300 text-[10px] cursor-pointer"
                            title="Vender por 70% do valor (-30% taxa)"
                          >
                            Vender ₵{sellVal}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1 text-[10px]">
                          {player.cars.map((c, idx) => (
                            <button
                              key={c.id}
                              onClick={() => {
                                musicEngine.playMenuBlip();
                                onAssignRole(h.id, 'driver', c.id);
                              }}
                              className={`px-2 py-0.5 rounded border cursor-pointer ${
                                h.role === 'driver' && h.assignedCarId === c.id
                                  ? 'bg-emerald-600 border-emerald-400 text-white font-bold'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            >
                              Piloto C{idx + 1}
                            </button>
                          ))}
                          <button
                            onClick={() => {
                              musicEngine.playMenuBlip();
                              onAssignRole(h.id, 'mechanic', null);
                            }}
                            className={`px-2 py-0.5 rounded border cursor-pointer ${
                              h.role === 'mechanic'
                                ? 'bg-orange-600 border-orange-400 text-white font-bold'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                            }`}
                          >
                            Mecânico
                          </button>
                          {player.cars[0] && (
                            <button
                              onClick={() => {
                                musicEngine.playMenuBlip();
                                onAssignRole(h.id, 'driver_mechanic', player.cars[0].id);
                              }}
                              className={`px-2 py-0.5 rounded border cursor-pointer ${
                                h.role === 'driver_mechanic'
                                  ? 'bg-amber-600 border-amber-400 text-white font-bold'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            >
                              Piloto+Mec
                            </button>
                          )}
                          <button
                            onClick={() => {
                              musicEngine.playMenuBlip();
                              onAssignRole(h.id, 'reserve', null);
                            }}
                            className={`px-2 py-0.5 rounded border cursor-pointer ${
                              h.role === 'reserve'
                                ? 'bg-zinc-700 border-zinc-500 text-white font-bold'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                            }`}
                          >
                            Reserva
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: CAR DEALERSHIP & UPGRADES ================= */}
      {tab === 'cars' && (
        <div className="space-y-4">
          {/* Buy Cars */}
          <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
              <span className="font-black uppercase text-white">
                CONCESSIONÁRIA ({player.cars.length}/{player.carSlots} SLOTS OCUPADOS)
              </span>
              {player.carSlots < 2 && (
                <button
                  onClick={() => {
                    musicEngine.playCashRegister();
                    onUnlockSecondSlot();
                  }}
                  disabled={player.cash < BALANCE_CONFIG.cars.secondSlotUnlockCost}
                  className="px-3 py-1.5 rounded bg-yellow-500/20 hover:bg-yellow-500/30 disabled:opacity-40 border border-yellow-500/60 text-yellow-200 font-bold cursor-pointer"
                >
                  + Comprar 2º Slot de Garagem (₵{BALANCE_CONFIG.cars.secondSlotUnlockCost.toLocaleString('pt-BR')})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
              {ARCH_LIST.map((archId) => {
                const spec = CAR_ARCHETYPES[archId];
                const price = BALANCE_CONFIG.cars.basePrices[archId];
                const canBuy = player.cars.length < player.carSlots && player.cash >= price;
                return (
                  <div key={archId} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-sm font-black text-white">{spec.name}</div>
                      <div className="text-emerald-400 font-black text-lg mt-0.5">
                        ₵{price.toLocaleString('pt-BR')}
                      </div>
                      <div className="mt-2 space-y-1 text-[11px] text-zinc-400">
                        <div>⚡ Vel. Máx: <strong className="text-white">{spec.topSpeedKmh} km/h</strong></div>
                        <div>🛡 Blindagem: <strong className="text-white">{spec.maxHp} HP / Def {spec.defense}</strong></div>
                        <div>🔫 Armas: <strong className="text-white">{spec.bullets}b • {spec.mines}M • {spec.missiles}🚀</strong></div>
                        <div>✨ Estilo: <strong className="text-cyan-300">{spec.styleMultiplier}× aud.</strong></div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        musicEngine.playCashRegister();
                        onBuyCar(archId);
                      }}
                      disabled={!canBuy}
                      className="w-full py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase cursor-pointer"
                    >
                      {player.cars.length >= player.carSlots ? 'Garagem Cheia' : 'Comprar Carro'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Player's Owned Cars + Upgrades */}
          {player.cars.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {player.cars.map((car) => {
                const rep = getCarRepairCost(car, mech.isDualRole, mech.repairDiscount);
                const sellVal = Math.round(
                  BALANCE_CONFIG.cars.basePrices[car.archetype] * BALANCE_CONFIG.cars.carSellMultiplier
                );
                return (
                  <div key={car.id} className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3 font-mono text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-white flex items-center gap-2">
                          <Wrench className="w-4 h-4 text-orange-400" /> {car.label}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          HP: <strong className={car.needsRebuild ? 'text-red-400' : 'text-emerald-400'}>{car.currentHp}/{car.maxHp}</strong> • Teto Carcaça: <strong>{Math.round(car.hpCapRatio * 100)}%</strong> • Mecânico Tier <strong>{mech.tier}</strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(car.needsRebuild || car.currentHp < rep.targetHp) && (
                          <button
                            onClick={() => {
                              musicEngine.playCashRegister();
                              onRepairCar(car.id);
                            }}
                            disabled={!mech.human || player.cash < rep.cost}
                            title={!mech.human ? 'Aloque ou contrate 1 humano como Mecânico para reparar/reconstruir!' : undefined}
                            className="px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                          >
                            {!mech.human
                              ? 'Requer Mecânico'
                              : car.needsRebuild
                                ? `Reconstruir ₵${rep.cost}`
                                : `Reparar ₵${rep.cost}`}
                          </button>
                        )}
                        <button
                          onClick={() => {
                            musicEngine.playCashRegister();
                            onSellCar(car.id);
                          }}
                          className="px-2.5 py-1.5 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-700/50 text-red-300 text-[11px] cursor-pointer"
                        >
                          Vender ₵{sellVal}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] text-zinc-400 uppercase font-bold">
                        {isOpening ? 'Upgrades Básicos de Abertura (com trade-offs)' : 'Upgrades da Oficina (Tiers 1–3)'}
                      </div>
                      {availableUpgrades.map((uKey) => {
                        const spec = BALANCE_CONFIG.upgrades[uKey];
                        const lvl = car.upgrades[uKey] ?? 0;
                        const maxed = lvl >= spec.maxLevel;
                        const reqTier = !maxed ? spec.tierRequiredByLevel[lvl] : 1;
                        const cost = !maxed ? spec.costs[lvl] : 0;
                        const lockedByTier = !maxed && (!mech.canInstallUpgrades || mech.tier < reqTier);
                        return (
                          <div
                            key={uKey}
                            className="p-2 rounded bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-white font-bold">
                                {spec.name} <span className="text-orange-400">Nv {lvl}/{spec.maxLevel}</span>
                              </div>
                              <div className="text-[10px] text-emerald-400">{spec.shortDesc}</div>
                              <div className="text-[10px] text-amber-400/90">Trade-off: {spec.tradeoffDesc}</div>
                            </div>
                            <button
                              onClick={() => {
                                musicEngine.playCashRegister();
                                onBuyUpgrade(car.id, uKey);
                              }}
                              disabled={maxed || lockedByTier || player.cash < cost}
                              className="px-3 py-1.5 rounded bg-orange-600 hover:bg-orange-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                            >
                              {maxed ? 'MÁX' : !mech.canInstallUpgrades ? 'Precisa Mecânico' : lockedByTier ? `Req. Mec T${reqTier}` : `₵${cost}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: ROGUELIKE SPONSORS (11 GTA LOGOS!) ================= */}
      {tab === 'sponsors' && (
        <div className="space-y-4">
          {player.sponsor && (
            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/50 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              {(() => {
                const brand = SPONSOR_BRANDS.find((b) => b.id === player.sponsor!.brandId);
                const fee = brand ? brand.cancelFeePerRace * player.sponsor!.racesRemaining : 0;
                return (
                  <>
                    <div className="flex items-center gap-3">
                      {brand && (
                        <img
                          src={brand.logoPath}
                          alt={brand.name}
                          className="w-14 h-14 rounded-lg object-cover border border-emerald-500/50"
                        />
                      )}
                      <div>
                        <div className="text-emerald-300 font-black uppercase flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" /> CONTRATO ATIVO: {brand?.name}
                        </div>
                        <div className="text-zinc-300 text-[11px]">
                          {player.sponsor!.racesRemaining}/{player.sponsor!.totalRaces} corridas restantes • {brand?.identityTag}
                        </div>
                        {brand && (() => {
                          const gs = evaluateSponsorContractGoal(brand.id, player.sponsor!.progress);
                          return (
                            <div className="text-[10px] text-amber-300 mt-0.5">
                              🎯 Meta: {brand.contractGoalTitle} ({gs.met ? '✓ Cumprida!' : gs.currentLabel}) • Bônus +₵{brand.contractCompletionBonus}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        musicEngine.playCashRegister();
                        onCancelSponsor();
                      }}
                      className="px-3 py-1.5 rounded bg-red-950/70 hover:bg-red-900 border border-red-600/60 text-red-200 font-bold cursor-pointer"
                    >
                      Rescindir Contrato (Multa ₵{fee.toLocaleString('pt-BR')})
                    </button>
                  </>
                );
              })()}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 font-mono text-xs">
            {sortedSponsors.map((brand, idx) => {
              const unlocked = player.fame >= brand.minFame;
              const isActive = player.sponsor?.brandId === brand.id;
              const canSign = canPlayerSignSponsorBrand(player, brand.id);
              const isBlocked = unlocked && !player.sponsor && player.blockedSponsorBrandId === brand.id && !canSign;
              const { bonus: effBonus, isRenewal } = getEffectiveSponsorSigningBonus(player, brand.id);
              const isRecommended = unlocked && idx === 0 && !player.sponsor && !isBlocked;
              return (
                <div
                  key={brand.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    isActive
                      ? 'bg-emerald-950/25 border-emerald-400'
                      : isBlocked
                        ? 'bg-red-950/20 border-red-900/60 opacity-60'
                        : isRenewal
                          ? 'bg-amber-950/25 border-amber-400/75'
                          : unlocked
                            ? 'bg-[#0e1018] border-zinc-800 hover:border-zinc-600'
                            : 'bg-zinc-950/60 border-zinc-900 opacity-55'
                  }`}
                >
                  <div>
                    <div className="flex items-start gap-3">
                      <img
                        src={brand.logoPath}
                        alt={brand.name}
                        className="w-20 h-20 rounded-xl object-cover border border-zinc-700 shrink-0 bg-black"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[9px] text-yellow-300 font-bold">
                            TIER {brand.tier}
                          </span>
                          <span className="text-[10px] text-cyan-300">Fama {brand.minFame}+</span>
                          {isRenewal && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/70 text-[9px] text-amber-300 font-black">
                              ★ RENOVAÇÃO +20%
                            </span>
                          )}
                          {isBlocked && (
                            <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/60 text-[9px] text-red-300 font-black">
                              🚫 BLOQUEADA
                            </span>
                          )}
                          {isRecommended && !isRenewal && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/60 text-[9px] text-emerald-300 font-black">
                              ★ RECOMENDADO
                            </span>
                          )}
                        </div>
                        <div className="text-base font-black text-white mt-0.5">{brand.name}</div>
                        <div className="text-[10px] text-zinc-400">{brand.segment}</div>
                        <div className="text-[11px] text-orange-300 italic mt-1 leading-tight">
                          &quot;{brand.slogan}&quot;
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[10px]">
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">{isRenewal ? 'LUVAS +20%' : 'LUVAS'}</div>
                        <div className="text-emerald-400 font-bold flex items-center justify-center gap-0.5">
                          <Coins className="w-3 h-3" /> ₵{effBonus}
                        </div>
                      </div>
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">DURAÇÃO</div>
                        <div className="text-white font-bold">{brand.durationRaces} corr.</div>
                      </div>
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">ENTREGA</div>
                        <div className="text-amber-300 font-bold">+₵{brand.contractCompletionBonus}</div>
                      </div>
                    </div>

                    <div className="mt-2 p-2 rounded bg-zinc-950 border border-zinc-800/80 text-[10px]">
                      <div className="text-amber-300 font-bold">🎯 Meta: {brand.contractGoalTitle}</div>
                      <div className="text-zinc-400 leading-snug mt-0.5">{brand.contractGoalDescription}</div>
                    </div>

                    <div className="mt-2 text-[10px] text-zinc-400">
                      <span className="text-cyan-300 font-bold flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> {brand.identityTag}
                      </span>
                      <div className="mt-1 space-y-0.5 text-zinc-500">
                        {brand.clauses.slice(0, 2).map((c) => (
                          <div key={c.id} className="truncate">• {c.title}: {c.description}</div>
                        ))}
                        <div>+ {brand.clauses.length - 2} cláusulas Roguelike no deck ({brand.clauses.length} total) • Multa ₵{brand.cancelFeePerRace}/et.</div>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      musicEngine.playCashRegister();
                      onSignSponsor(brand.id);
                    }}
                    disabled={!canSign}
                    className="w-full py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {!unlocked ? (
                      <>
                        <Lock className="w-3.5 h-3.5" /> Requer Fama {brand.minFame}
                      </>
                    ) : isActive ? (
                      'CONTRATO ATIVO'
                    ) : isBlocked ? (
                      '🚫 BLOQUEADA (META FALHOU)'
                    ) : player.sponsor ? (
                      'Rescinda o atual primeiro'
                    ) : (
                      <>
                        <Shield className="w-3.5 h-3.5" /> {isRenewal ? 'Renovar' : 'Assinar'} (+₵{effBonus} Luvas)
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* ================= TAB 4: OFFSEASON HQ, RATIONS & DOWNGRADES (T2+) ================= */}
      {!isOpening && tab === 'hq' && (
        <div className="space-y-4 font-mono text-xs">
          {/* Rations & Malnutrition Status */}
          <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-black text-white uppercase flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-orange-400" /> RAÇÃO DA EQUIPE & SAÚDE NUTRICIONAL
              </span>
              <span className="text-[10px] text-amber-300">
                1T Lixo = Desnutrido • 2T = Debilitado (15% óbito) • 3T = Inanição Crítica (85% horizontal!)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['cheap', 'standard', 'premium'] as RationLevelId[]).map((rId) => {
                const r = BALANCE_CONFIG.rations[rId];
                const active = player.rationLevel === rId;
                return (
                  <button
                    key={rId}
                    onClick={() => {
                      musicEngine.playMenuBlip();
                      onSetRation(rId);
                    }}
                    className={`p-3 rounded-lg border text-left cursor-pointer ${
                      active
                        ? 'bg-orange-500/20 border-orange-400 text-white'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <div className="font-bold">{r.name}</div>
                    <div className="text-emerald-400 font-bold mt-0.5">₵{r.costPerHuman}/humano/etapa</div>
                    <div className="text-[10px] text-zinc-400 mt-1">{r.desc}</div>
                  </button>
                );
              })}
            </div>

            {myHumans.some((h) => (h.malnutritionStage ?? 0) > 0) && (
              <div className="p-3 rounded-lg bg-red-950/35 border border-red-500/50 space-y-1">
                <div className="text-[10px] font-black uppercase text-red-300">
                  ⚠️ Humanos afetados pela Ração Lixo no elenco:
                </div>
                <div className="flex flex-wrap gap-2">
                  {myHumans
                    .filter((h) => (h.malnutritionStage ?? 0) > 0)
                    .map((h) => {
                      const m = getMalnutritionMeta(h.malnutritionStage);
                      return (
                        <span
                          key={h.id}
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold ${m?.colorClass ?? ''}`}
                        >
                          {h.profile.name}: {m?.shortBadge} ({h.cheapRationRaces} corr. lixo)
                        </span>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          {/* Housing Upgrade / Downgrade */}
          <div className="p-4 rounded-xl bg-[#0d0f17] border border-cyan-500/40 space-y-3">
            <div className="text-sm font-black text-white uppercase flex items-center gap-2">
              <Bed className="w-4 h-4 text-cyan-400" /> ALOJAMENTO (EXPANDIR OU DEMOLIR PARA CORTAR CUSTOS)
            </div>
            {(() => {
              const curH = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel) ?? BALANCE_CONFIG.housing[0];
              const nextH = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel + 1);
              const prevH = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel - 1);
              const demoFee = getHousingDowngradeCost(player.housingLevel);
              const rosterFitsLower = prevH ? myHumans.length <= prevH.humanSlots : false;
              return (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-black text-white text-sm">
                      Nv {curH.level}/4: {curH.name} ({myHumans.length}/{curH.humanSlots} humanos)
                    </div>
                    <div className="text-[11px] text-zinc-400">{curH.desc}</div>
                    <div className="text-[11px] text-amber-300 mt-0.5">
                      Manutenção atual: <strong>₵{curH.upkeepPerRace}/corrida</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {nextH && (
                      <button
                        onClick={() => {
                          musicEngine.playCashRegister();
                          onUpgradeHousing();
                        }}
                        disabled={player.cash < nextH.upgradeCost}
                        className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-black uppercase text-[11px] cursor-pointer"
                      >
                        Melhorar → {nextH.name} (₵{nextH.upgradeCost})
                      </button>
                    )}
                    {prevH && (
                      <button
                        onClick={() => {
                          musicEngine.playMenuBlip();
                          onDowngradeHousing();
                        }}
                        disabled={!rosterFitsLower || player.cash < demoFee}
                        title={
                          !rosterFitsLower
                            ? `Venda humanos antes: máx ${prevH.humanSlots} vagas no Nv ${prevH.level}`
                            : player.cash < demoFee
                              ? `Demolição exige ₵${demoFee} à vista`
                              : `Economiza ₵${curH.upkeepPerRace - prevH.upkeepPerRace}/corrida`
                        }
                        className="px-3 py-2 rounded-lg bg-red-950/70 hover:bg-red-900 border border-red-500/60 disabled:opacity-40 text-red-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Demolir → Nv {prevH.level} (Taxa ₵{demoFee} • -₵{curH.upkeepPerRace - prevH.upkeepPerRace}/et.)
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Extra HQ Facilities Upgrade & Downgrade */}
          <div className="p-4 rounded-xl bg-[#0d0f17] border border-purple-500/40 space-y-3">
            <div className="text-sm font-black text-white uppercase">
              🏗️ ESTRUTURAS EXTRAS DA SEDE (CONSTRUIR OU DEMOLIR 20% À VISTA)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['training', 'marketing', 'aesthetics', 'giftshop'] as FacilityKey[]).map((fKey) => {
                const spec = BALANCE_CONFIG.facilities[fKey];
                const curLvl = player.facilities?.[fKey] ?? 0;
                const maxed = curLvl >= 3;
                const nextCost = !maxed ? ((spec.costs as readonly number[])[curLvl] ?? 0) : 0;
                const curUpkeep = (spec.upkeepPerRace as readonly number[])[curLvl] ?? 0;
                const prevUpkeep = curLvl > 0 ? ((spec.upkeepPerRace as readonly number[])[curLvl - 1] ?? 0) : 0;
                const demoFee = getFacilityDowngradeCost(fKey, curLvl);
                return (
                  <div
                    key={fKey}
                    className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-white text-xs">{spec.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/40 text-purple-300 text-[10px] font-bold">
                          Nv {curLvl}/3
                        </span>
                      </div>
                      <div className="text-[10px] text-emerald-300 leading-snug">{spec.shortDesc}</div>
                      <div className="text-[10px] text-amber-300/90">Manutenção: ₵{curUpkeep}/etapa</div>
                    </div>
                    <div className="space-y-1.5">
                      <button
                        onClick={() => {
                          musicEngine.playCashRegister();
                          onUpgradeFacility(fKey);
                        }}
                        disabled={maxed || player.cash < nextCost}
                        className="w-full py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase text-[10px] cursor-pointer"
                      >
                        {maxed ? '✓ MÁXIMO' : `Construir Nv ${curLvl + 1} (₵${nextCost.toLocaleString('pt-BR')})`}
                      </button>
                      {curLvl > 0 && (
                        <button
                          onClick={() => {
                            musicEngine.playMenuBlip();
                            onDowngradeFacility(fKey);
                          }}
                          disabled={player.cash < demoFee}
                          className="w-full py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 border border-red-500/50 disabled:opacity-40 text-red-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Demolir → Nv {curLvl - 1} (₵{demoFee} • -₵{curUpkeep - prevUpkeep}/et.)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
