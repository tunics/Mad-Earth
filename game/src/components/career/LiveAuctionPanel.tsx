import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  FastForward,
  Gavel,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { BALANCE_CONFIG } from '../../sim/balanceConfig';
import {
  calculateHumanPrice,
  calculateHumanSellPrice,
  getMalnutritionMeta,
  getPlayerTeam,
  getTeamHumans,
  getTeamHumanSlotLimit,
} from '../../sim/careerEngine';
import type { CareerState } from '../../sim/careerTypes';
import type { AnySkillKey } from '../../sim/skillDescriptions';
import { musicEngine } from '../../audio/musicEngine';
import { HumanPortrait } from '../HumanPortrait';
import { SkillTooltipWrap } from './SkillBadgeTooltip';

interface LiveAuctionPanelProps {
  career: CareerState;
  onBid: (increment: number) => void;
  onTickAi: () => { didBid: boolean; allAiPassed: boolean };
  onCloseLot: () => void;
  onFastForwardLot: () => void;
  onStartPlayerAuction: (humanId: string, askMultiplier: 0.8 | 1.0 | 1.2) => void;
  onAdvanceStage: () => void;
  onSkipAuction: () => void;
  onInspectHuman: (humanId: string) => void;
}

export const LiveAuctionPanel: React.FC<LiveAuctionPanelProps> = ({
  career,
  onBid,
  onTickAi,
  onCloseLot,
  onFastForwardLot,
  onStartPlayerAuction,
  onAdvanceStage,
  onSkipAuction,
  onInspectHuman,
}) => {
  const auction = career.auction;
  const player = getPlayerTeam(career);
  const myHumans = getTeamHumans(career, player.teamId, true);
  const rosterFull = myHumans.length >= getTeamHumanSlotLimit(player);
  const isOpening = career.phase === 'opening_setup';

  const durationSec = BALANCE_CONFIG.market.auctionDurationSec;
  const antiSnipeSec = BALANCE_CONFIG.market.auctionAntiSnipeSec;

  const [timeLeft, setTimeLeft] = useState<number>(durationSec);
  const [antiSnipeFlash, setAntiSnipeFlash] = useState<boolean>(false);
  const [askMultByHuman, setAskMultByHuman] = useState<Record<string, 0.8 | 1.0 | 1.2>>({});

  // Track lot identity to reset 25s timer cleanly when a new lot starts
  const activeLotKey =
    auction && auction.activeLot && !auction.lotFinished
      ? `${auction.stage}:${auction.activeLot.humanId}:${auction.activeLot.startingBid}`
      : null;

  const prevLotKeyRef = useRef<string | null>(null);
  const prevRoundRef = useRef<number>(auction?.round ?? 1);
  const onTickAiRef = useRef(onTickAi);
  onTickAiRef.current = onTickAi;
  const onCloseLotRef = useRef(onCloseLot);
  onCloseLotRef.current = onCloseLot;

  useEffect(() => {
    if (activeLotKey !== prevLotKeyRef.current) {
      prevLotKeyRef.current = activeLotKey;
      prevRoundRef.current = auction?.round ?? 1;
      setTimeLeft(durationSec);
      setAntiSnipeFlash(false);
    }
  }, [activeLotKey, auction?.round, durationSec]);

  // Anti-snipe extension when a new bid lands under 8s
  useEffect(() => {
    if (!activeLotKey || !auction) return;
    if (auction.round > prevRoundRef.current) {
      prevRoundRef.current = auction.round;
      setTimeLeft((prev) => {
        if (prev < antiSnipeSec) {
          setAntiSnipeFlash(true);
          setTimeout(() => setAntiSnipeFlash(false), 1200);
          return antiSnipeSec;
        }
        return prev;
      });
    }
  }, [activeLotKey, auction?.round, antiSnipeSec]);

  // 1-second countdown interval while a lot is live
  useEffect(() => {
    if (!activeLotKey) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onCloseLotRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeLotKey]);

  // Organic AI bidding tick every ~1.35s while a lot is live
  useEffect(() => {
    if (!activeLotKey) return;
    const aiInterval = window.setInterval(() => {
      const res = onTickAiRef.current();
      if (res.didBid) {
        musicEngine.playMenuBlip();
      } else if (res.allAiPassed) {
        // If player is selling (Phase 2) or already passed/leading and NO AI wants to bid, trim clock to 3s for snappy pacing!
        setTimeLeft((prev) => (prev > 4 ? 4 : prev));
      }
    }, BALANCE_CONFIG.market.auctionAiTickIntervalMs);
    return () => window.clearInterval(aiInterval);
  }, [activeLotKey]);

  if (!auction || auction.finished) return null;

  const activeLot = auction.activeLot;
  const activeHuman = activeLot ? career.worldHumans[activeLot.humanId] : null;
  const isPlayerSeller = Boolean(activeLot && activeLot.sellerTeamId === player.teamId);
  const playerIsHighest = auction.highestBidderTeamId === player.teamId;
  const highestTeam = auction.highestBidderTeamId
    ? career.teams.find((t) => t.teamId === auction.highestBidderTeamId) ?? null
    : null;

  const minNextBid = auction.highestBidderTeamId
    ? auction.currentBid + BALANCE_CONFIG.market.auctionMinIncrement
    : auction.currentBid;
  const bigNextBid = auction.highestBidderTeamId
    ? auction.currentBid + BALANCE_CONFIG.market.auctionBigIncrement
    : auction.currentBid + 250;

  const timerPct = Math.max(0, Math.min(100, (timeLeft / durationSec) * 100));
  const timerColor =
    timeLeft <= 5 ? 'bg-red-500' : timeLeft <= 10 ? 'bg-amber-400' : 'bg-emerald-400';

  const offerableHumans = myHumans.filter((h) => !auction.playerAuctionedHumanIds.includes(h.id));

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-950/45 via-[#13111c] to-[#0d1018] border-2 border-yellow-500/60 space-y-4 font-mono">
      {/* Top 3-Phase Stepper + Skip Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-yellow-500/25">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase">
          <span
            className={`px-2.5 py-1 rounded-full border ${
              auction.stage === 'rare_rookie'
                ? 'bg-yellow-500/25 border-yellow-400 text-yellow-200'
                : 'bg-zinc-900 border-zinc-700 text-zinc-500'
            }`}
          >
            1. Fenômeno Raro
          </span>
          {!isOpening && (
            <>
              <span className="text-zinc-600">→</span>
              <span
                className={`px-2.5 py-1 rounded-full border ${
                  auction.stage === 'player_offer'
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-500'
                }`}
              >
                2. Suas Ofertas
              </span>
              <span className="text-zinc-600">→</span>
              <span
                className={`px-2.5 py-1 rounded-full border ${
                  auction.stage === 'ai_offers'
                    ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-500'
                }`}
              >
                3. Ofertas Rivais
              </span>
            </>
          )}
        </div>

        <button
          onClick={() => {
            musicEngine.playMenuBlip();
            onSkipAuction();
          }}
          className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] text-zinc-300 flex items-center gap-1.5 cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" /> Pular Leilão Inteiro
        </button>
      </div>

      {/* === LIVE LOT VIEW (Phase 1 Rare, Phase 2 Active Player Offer, or Phase 3 Rival Offer) === */}
      {activeLot && activeHuman && (
        <div className="space-y-3">
          {/* Countdown Timer Strip (when live) */}
          {!auction.lotFinished && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black uppercase text-yellow-300 flex items-center gap-1.5">
                  <Gavel className="w-4 h-4" />
                  {activeLot.isRareFenomeno
                    ? 'FASE 1 • FENÔMENO RARO DA SAFRA'
                    : isPlayerSeller
                      ? 'FASE 2 • SEU HUMANO NO MARTELO'
                      : `FASE 3 • OFERTA RIVAL (${activeLot.sellerLabel})`}
                </span>
                <div className="flex items-center gap-2">
                  {antiSnipeFlash && (
                    <span className="px-2 py-0.5 rounded bg-red-500/25 border border-red-400 text-red-200 text-[10px] font-black animate-pulse">
                      +8s ANTI-SNIPE!
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-1 rounded-lg border font-black flex items-center gap-1 ${
                      timeLeft <= 5
                        ? 'bg-red-950/80 border-red-500 text-red-300 animate-pulse'
                        : 'bg-zinc-950 border-yellow-500/50 text-yellow-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" /> {timeLeft}s
                  </span>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-900 overflow-hidden border border-zinc-800">
                <div
                  className={`h-full transition-all duration-500 ${timerColor}`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Main Lot Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 flex items-start gap-4">
              <HumanPortrait
                seed={activeHuman.portraitSeed}
                teamPrimary={activeLot.isRareFenomeno ? '#f59e0b' : '#06b6d4'}
                teamAccent={activeLot.isRareFenomeno ? '#fef08a' : '#e2e8f0'}
                scars={activeHuman.scars}
                hasTitle={Boolean(activeHuman.profile.earnedTitle)}
                size={88}
                onClick={() => onInspectHuman(activeHuman.id)}
              />
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => onInspectHuman(activeHuman.id)}
                    className="text-lg sm:text-xl font-black text-white hover:text-cyan-300 text-left cursor-pointer"
                  >
                    {activeHuman.profile.name}
                  </button>
                  {activeLot.isRareFenomeno && (
                    <span className="px-2 py-0.5 rounded bg-yellow-400/20 border border-yellow-400 text-yellow-200 text-[10px] font-black flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> RARO DA SAFRA
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] text-amber-300 font-bold">
                    {activeHuman.profile.trait} ({activeHuman.profile.rarity})
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-500/50 text-orange-300 font-black">
                    PP {activeHuman.pp}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 font-bold">
                    FAMA {activeHuman.profile.skills.fama}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300">
                    {activeHuman.age} anos
                  </span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-amber-300">
                    MEC {activeHuman.mecanica}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-emerald-300">
                    Passe Est. ₵{calculateHumanPrice(activeHuman).toLocaleString('pt-BR')}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-[10px] text-zinc-300 pt-1">
                  {(
                    [
                      ['VEL', 'velocidade', activeHuman.profile.skills.velocidade],
                      ['CUR', 'curvas', activeHuman.profile.skills.curvas],
                      ['PRE', 'precisao', activeHuman.profile.skills.precisao],
                      ['EST', 'estamina', activeHuman.profile.skills.estamina],
                      ['ATA', 'ataque', activeHuman.profile.skills.ataque],
                      ['SOB', 'sobrevivencia', activeHuman.profile.skills.sobrevivencia],
                      ['CAR', 'carisma', activeHuman.profile.skills.carisma],
                      ['SRT*', 'sorte', activeHuman.profile.skills.sorte],
                    ] as Array<[string, AnySkillKey, number]>
                  ).map(([lbl, key, val]) => (
                    <SkillTooltipWrap key={lbl} skill={key}>
                      <div className="px-1.5 py-0.5 rounded bg-zinc-950/90 border border-zinc-800 hover:border-cyan-500/50 flex justify-between">
                        <span className="text-zinc-500">{lbl}</span>
                        <span className={key === 'sorte' ? 'text-yellow-300 font-bold' : 'text-white font-bold'}>
                          {val}
                        </span>
                      </div>
                    </SkillTooltipWrap>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Bid Console */}
            <div className="lg:col-span-5 p-3.5 rounded-xl bg-zinc-950/90 border border-yellow-500/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-zinc-400 uppercase">
                    {auction.highestBidderTeamId ? 'MAIOR LANCE ATUAL' : 'LANCE INICIAL'}
                  </div>
                  <div className="text-2xl font-black text-yellow-300">
                    ₵{auction.currentBid.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  <div className="text-zinc-500">Liderando:</div>
                  <div className="font-black text-white">
                    {highestTeam
                      ? highestTeam.isPlayer
                        ? `🙋 VOCÊ (${highestTeam.code})`
                        : `${highestTeam.hudName} (${highestTeam.code})`
                      : 'Nenhum lance ainda'}
                  </div>
                </div>
              </div>

              {!auction.lotFinished ? (
                <>
                  {!isPlayerSeller ? (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <button
                          onClick={() => {
                            musicEngine.playCashRegister();
                            onBid(BALANCE_CONFIG.market.auctionMinIncrement);
                          }}
                          disabled={
                            rosterFull ||
                            auction.playerPassed ||
                            playerIsHighest ||
                            player.cash < minNextBid
                          }
                          className="py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase cursor-pointer"
                        >
                          {playerIsHighest
                            ? '✓ Seu Lance!'
                            : rosterFull
                              ? 'Alojamento Cheio'
                              : `Lance ₵${minNextBid}`}
                        </button>
                        <button
                          onClick={() => {
                            musicEngine.playCashRegister();
                            onBid(BALANCE_CONFIG.market.auctionBigIncrement);
                          }}
                          disabled={
                            rosterFull ||
                            auction.playerPassed ||
                            playerIsHighest ||
                            player.cash < bigNextBid
                          }
                          className="py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase cursor-pointer"
                        >
                          Forte ₵{bigNextBid}
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          musicEngine.playMenuBlip();
                          onFastForwardLot();
                        }}
                        className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs uppercase cursor-pointer"
                      >
                        ⚡ Passar / Acelerar Martelo
                      </button>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-500/40 rounded-lg p-2">
                        📢 Aguardando lances das 9 empresas rivais... Só dá lance quem tiver interesse real no seu humano!
                      </div>
                      <button
                        onClick={() => {
                          musicEngine.playMenuBlip();
                          onFastForwardLot();
                        }}
                        className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase cursor-pointer"
                      >
                        ⚡ Acelerar Martelo Agora
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2.5">
                  <div
                    className={`p-3 rounded-lg border text-xs font-black ${
                      auction.lotResult === 'sold'
                        ? 'bg-emerald-950/55 border-emerald-500 text-emerald-200'
                        : 'bg-amber-950/55 border-amber-500 text-amber-200'
                    }`}
                  >
                    {auction.lotResult === 'sold'
                      ? `✅ VENDIDO para ${auction.lastWinnerName} por ₵${auction.currentBid.toLocaleString('pt-BR')}!`
                      : activeLot.sellerTeamId === null
                        ? '📉 LEILÃO FRACASSADO! Ninguém deu lance — enviado para o Mercado Direto!'
                        : isPlayerSeller
                          ? '📉 VENDA FRACASSADA! Nenhuma empresa quis — voltou pro seu elenco (pode vender a mercado com -30%).'
                          : '📉 LEILÃO FRACASSADO! Nenhuma equipe quis — retornou ao elenco rival.'}
                  </div>

                  {auction.stage !== 'player_offer' && (
                    <button
                      onClick={() => {
                        musicEngine.playMenuConfirm();
                        onAdvanceStage();
                      }}
                      className="w-full py-2.5 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-black uppercase text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {auction.stage === 'rare_rookie'
                        ? isOpening
                          ? 'Concluir Leilão & Ir ao Mercado Direto →'
                          : 'Avançar para Fase 2 (Suas Ofertas) →'
                        : auction.aiOfferQueue.length > 0
                          ? `Próxima Oferta Rival (${auction.aiOfferQueue.length} restante) →`
                          : 'Encerrar Leilão & Ir ao Mercado Direto →'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === PHASE 2 SELECTION PANEL: OFFER PLAYER'S OWN HUMANS === */}
      {auction.stage === 'player_offer' && (!activeLot || auction.lotFinished) && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-black text-cyan-300 uppercase flex items-center gap-1.5">
                <Tag className="w-4 h-4" /> FASE 2 — LEILOAR SEUS PRÓPRIOS HUMANOS (100% LÍQUIDO!)
              </div>
              <div className="text-[11px] text-zinc-400">
                Precisando de caixa? Ofereça qualquer humano seu no martelo! Se uma rival comprar, você leva <strong>100% do lance</strong> (sem o corte de -30% do mercado direto). Se fracassar, ainda pode vender no Mercado Direto depois.
              </div>
            </div>
            <button
              onClick={() => {
                musicEngine.playMenuConfirm();
                onAdvanceStage();
              }}
              className="px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black uppercase text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              Ir para Fase 3 (Ofertas Rivais) <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {offerableHumans.length === 0 ? (
            <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
              Nenhum humano restante elegível para leilão nesta janela. Avance para a Fase 3!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {offerableHumans.map((h) => {
                const mVal = calculateHumanPrice(h);
                const directVal = calculateHumanSellPrice(h, player.housingLevel);
                const mult = askMultByHuman[h.id] ?? 1.0;
                const askPrice = Math.max(300, Math.round((mVal * mult) / 50) * 50);
                const malMeta = getMalnutritionMeta(h.malnutritionStage ?? 0);
                return (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl bg-zinc-950 border border-cyan-500/35 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <HumanPortrait
                        seed={h.portraitSeed}
                        teamPrimary={player.primaryColor}
                        teamAccent={player.accentColor}
                        scars={h.scars}
                        hasTitle={Boolean(h.profile.earnedTitle)}
                        size={46}
                        onClick={() => onInspectHuman(h.id)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-black text-white text-xs truncate">
                          {h.profile.name}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          PP <strong className="text-orange-300">{h.pp}</strong> • MEC {h.mecanica} • Fama {h.profile.skills.fama} • {h.age}a
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                          <span className="text-emerald-400">Passe ₵{mVal}</span>
                          <span className="text-zinc-500">|</span>
                          <span className="text-zinc-400">Mercado Direto: ₵{directVal}</span>
                          {malMeta && (
                            <span className={`px-1.5 py-0.2 rounded border text-[9px] ${malMeta.colorClass}`}>
                              {malMeta.shortBadge}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
                      <div className="flex items-center gap-1 text-[10px]">
                        {([
                          [0.8, '80% Rápido'],
                          [1.0, '100% Justo'],
                          [1.2, '120% Caro'],
                        ] as const).map(([m, lbl]) => (
                          <button
                            key={m}
                            onClick={() => setAskMultByHuman((prev) => ({ ...prev, [h.id]: m }))}
                            className={`px-2 py-1 rounded border cursor-pointer ${
                              mult === m
                                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <button
                        onClick={() => {
                          musicEngine.playMenuConfirm();
                          onStartPlayerAuction(h.id, mult);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-black uppercase text-[10px] flex items-center gap-1 cursor-pointer"
                      >
                        <TrendingUp className="w-3.5 h-3.5" /> Leiloar (₵{askPrice})
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Live Auction Log */}
      <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-zinc-300 bg-zinc-950/75 p-2.5 rounded-lg border border-zinc-800">
        {auction.log.slice(-7).map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>
    </div>
  );
};
