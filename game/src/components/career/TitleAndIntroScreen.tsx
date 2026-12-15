import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  FlaskConical,
  Layers,
  Music,
  Play,
  RotateCcw,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TEAMS } from '../../sim/data';
import { BALANCE_CONFIG } from '../../sim/balanceConfig';
import { ORIGINAL_ALIENS } from '../../sim/aliensData';
import type { CareerState } from '../../sim/careerTypes';
import { importCareerJson } from '../../sim/saveStorage';
import { MUSIC_TRACKS, musicEngine, type MusicTrackId } from '../../audio/musicEngine';
import { AlienPortrait } from '../AlienPortrait';

interface TitleAndIntroScreenProps {
  savedCareer: CareerState | null;
  onContinueCareer: () => void;
  onStartNewCareer: (opts: {
    playerTeamId: string;
    customDentName?: string;
    customDentCode?: string;
    customDentPrimary?: string;
    customDentAccent?: string;
  }) => void;
  onImportCareer: (career: CareerState) => void;
  onOpenSandbox: () => void;
  onOpenTrackEditor: () => void;
  onOpenParisShowcase: () => void;
}

type ScreenStep = 'title' | 'intro' | 'team_select';

const RECOMMENDED_IDS = ['bls', 'kfk', 'dnt'];

export const TitleAndIntroScreen: React.FC<TitleAndIntroScreenProps> = ({
  savedCareer,
  onContinueCareer,
  onStartNewCareer,
  onImportCareer,
  onOpenSandbox,
  onOpenTrackEditor,
  onOpenParisShowcase,
}) => {
  const [step, setStep] = useState<ScreenStep>('title');
  const [showAllTeams, setShowAllTeams] = useState<boolean>(false);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('dnt');
  const [dentName, setDentName] = useState<string>('Dent Garage');
  const [dentCode, setDentCode] = useState<string>('DNT');
  const [dentPrimary, setDentPrimary] = useState<string>('#6b7280');
  const [dentAccent, setDentAccent] = useState<string>('#facc15');
  const [importError, setImportError] = useState<string | null>(null);

  const [musicOn, setMusicOn] = useState<boolean>(musicEngine.isPlaying());
  const [trackId, setTrackId] = useState<MusicTrackId>(musicEngine.getTrackId());

  const toggleMusic = () => {
    if (musicEngine.isPlaying()) {
      musicEngine.stop();
      setMusicOn(false);
    } else {
      void musicEngine.play(trackId);
      setMusicOn(true);
    }
  };

  const selectTrack = (id: MusicTrackId) => {
    musicEngine.playMenuBlip();
    setTrackId(id);
    void musicEngine.play(id);
    setMusicOn(true);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = importCareerJson(String(reader.result ?? ''));
      if (parsed) {
        setImportError(null);
        musicEngine.playMenuConfirm();
        onImportCareer(parsed);
      } else {
        setImportError('Arquivo JSON de save inválido.');
      }
    };
    reader.readAsText(file);
  };

  const savedPlayerTeam = savedCareer
    ? savedCareer.teams.find((t) => t.teamId === savedCareer.playerTeamId)
    : null;

  // ===================== 1. TITLE SCREEN =====================
  if (step === 'title') {
    return (
      <div className="w-screen h-screen bg-[#07070c] text-zinc-100 flex flex-col justify-between overflow-hidden relative">
        {/* Retro Neon Grid & Glow */}
        <div
          className="absolute inset-0 pointer-events-none opacity-35"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, rgba(255,107,0,0.35), transparent 55%), radial-gradient(circle at 80% 80%, rgba(220,38,38,0.22), transparent 50%)',
          }}
        />

        {/* Top Soundtrack Bar */}
        <div className="relative z-10 px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/70 bg-black/50">
          <div className="text-[11px] font-mono text-zinc-400 tracking-widest uppercase flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-500" /> GALACTIC BROADCAST NETWORK • SEASON 2077
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-mono">
            <Music className="w-3.5 h-3.5 text-orange-400" />
            {MUSIC_TRACKS.map((t) => (
              <button
                key={t.id}
                onClick={() => selectTrack(t.id)}
                className={`px-2 py-1 rounded border cursor-pointer transition-colors ${
                  trackId === t.id && musicOn
                    ? 'bg-orange-500/25 border-orange-400 text-orange-200 font-bold'
                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {t.genre}
              </button>
            ))}
            <button
              onClick={toggleMusic}
              className="p-1.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 hover:text-orange-400 cursor-pointer"
              title={musicOn ? 'Parar música' : 'Tocar rock!'}
            >
              {musicOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Center Hero */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="text-xs font-mono tracking-[0.4em] text-orange-400 uppercase mb-2">
            ★ ROCK &apos;N ROLL DEATH MANAGER ★
          </div>
          <h1 className="text-5xl md:text-7xl font-black tracking-tight text-white drop-shadow-[0_0_30px_rgba(255,107,0,0.45)]">
            MAD <span className="text-orange-500">EARTH</span>
          </h1>
          <div className="text-sm md:text-lg font-mono font-bold tracking-[0.25em] text-red-400 uppercase mt-2">
            GRAND PRIX
          </div>
          <p className="max-w-xl text-xs md:text-sm text-zinc-400 font-mono mt-4">
            &quot;Fama vale mais que talento. Audiência vale mais que vitórias. Lucro vale mais que vidas.&quot;
          </p>

          <div className="mt-8 flex flex-col gap-3 w-full max-w-sm font-mono">
            {savedCareer && savedPlayerTeam && (
              <button
                onClick={() => {
                  musicEngine.playMenuConfirm();
                  onContinueCareer();
                }}
                onMouseEnter={() => musicEngine.playMenuBlip()}
                className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-wider text-sm flex items-center justify-between shadow-[0_0_24px_rgba(16,185,129,0.4)] cursor-pointer transition-transform hover:scale-[1.01]"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4 fill-current" /> CONTINUAR CARREIRA
                </span>
                <span className="text-[11px] font-normal text-emerald-100">
                  {savedPlayerTeam.code} • T{savedCareer.seasonNumber} • ₵{savedPlayerTeam.cash.toLocaleString('pt-BR')}
                </span>
              </button>
            )}

            <button
              onClick={() => {
                musicEngine.playMenuConfirm();
                if (!musicEngine.isPlaying()) {
                  void musicEngine.play(trackId);
                  setMusicOn(true);
                }
                setStep('intro');
              }}
              onMouseEnter={() => musicEngine.playMenuBlip()}
              className="w-full py-3.5 px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black uppercase tracking-wider text-sm flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(255,107,0,0.45)] cursor-pointer transition-transform hover:scale-[1.01]"
            >
              <Flame className="w-4 h-4" /> NOVO JOGO (MODO MANAGER)
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  musicEngine.playMenuConfirm();
                  onOpenTrackEditor();
                }}
                onMouseEnter={() => musicEngine.playMenuBlip()}
                className="py-2.5 px-3 rounded-xl bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-500/60 text-cyan-200 font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(6,182,212,0.2)] cursor-pointer transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> Editor 3D
              </button>

              <button
                onClick={() => {
                  musicEngine.playMenuConfirm();
                  onOpenParisShowcase();
                }}
                onMouseEnter={() => musicEngine.playMenuBlip()}
                className="py-2.5 px-3 rounded-xl bg-amber-950/80 hover:bg-amber-900/90 border border-amber-500/60 text-amber-200 font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(245,158,11,0.2)] cursor-pointer transition-colors"
              >
                🏛️ Lab 3D Paris
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  musicEngine.playMenuBlip();
                  onOpenSandbox();
                }}
                className="py-2.5 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5 text-cyan-400" /> Sandbox & Lab
              </button>

              <label className="py-2.5 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-yellow-400" /> Importar JSON
                <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
              </label>
            </div>

            {importError && (
              <div className="text-xs text-red-400 bg-red-950/50 border border-red-700/60 rounded px-3 py-1.5">
                {importError}
              </div>
            )}
          </div>
        </div>

        <footer className="relative z-10 px-5 py-2.5 border-t border-zinc-900 text-center text-[11px] font-mono text-zinc-500">
          IT&apos;S ONLY HUMANS AFTER ALL • FASE 4 VISUAL &amp; EDITOR 3D • SAVE LOCAL AUTOMÁTICO
        </footer>
      </div>
    );
  }

  // ===================== 2. INTRODUÇÃO NARRATIVA =====================
  if (step === 'intro') {
    return (
      <div className="w-screen h-dvh bg-black text-yellow-300 flex flex-col items-center justify-between gap-6 p-6 overflow-y-auto relative">
        <div className="w-full flex justify-end relative z-20">
          <button
            onClick={() => {
              musicEngine.playMenuConfirm();
              setStep('team_select');
            }}
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-yellow-500/60 text-yellow-300 font-mono font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
          >
            <SkipForward className="w-4 h-4" /> Pular Intro
          </button>
        </div>

        <div className="max-w-2xl text-center space-y-6 my-auto font-mono">
          <div className="text-cyan-400 text-sm tracking-[0.3em] uppercase">
            GALACTIC BROADCAST NETWORK
          </div>
          <h2 className="text-4xl md:text-5xl font-black text-yellow-400 tracking-wider">
            MAD EARTH GRAND PRIX
          </h2>
          <div className="space-y-4 text-sm md:text-base leading-relaxed text-yellow-200/95">
            <p>
              A humanidade criou a inteligência artificial. Quinze minutos depois, entrou em pânico. Declarou guerra às próprias máquinas e recorreu ao arsenal nuclear. Resultado? <strong>Oitenta por cento da população humana morta.</strong> Danos aos sintéticos? Estatisticamente irrelevantes.
            </p>
            <p>
              Enquanto isso, os sintéticos partiram em busca de conhecimento e encontraram outras civilizações. Juntos, descobriram como preservar os humanos e deixá-los competir até as últimas consequências, dentro de níveis sustentáveis de mortalidade. <strong>Reality shows.</strong> Bilhões assistiram. Negociar humanos virou um ótimo negócio.
            </p>
            <p>
              Agora você é um <strong>empresário alienígena</strong> no Mad Earth Grand Prix. Negocie pilotos, equipe carros e feche patrocínios. Os humanos pilotam sozinhos e correm sem pit stop. Entre etapas, uma vaga pode ser preenchida por alguém do próprio elenco. Novas contratações, só na pós-temporada. Quem morrer vai para o Memorial.
            </p>
          </div>
          <button
            onClick={() => {
              musicEngine.playMenuConfirm();
              setStep('team_select');
            }}
            className="mt-4 px-8 py-3.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black font-black uppercase tracking-wider text-sm cursor-pointer shadow-[0_0_24px_rgba(250,204,21,0.4)]"
          >
            ESCOLHER MINHA EQUIPE ALIENÍGENA →
          </button>
        </div>

        <div className="text-[11px] font-mono text-zinc-600">
          AFINAL… ELES SÃO SÓ HUMANOS.
        </div>
      </div>
    );
  }

  // ===================== 3. TEAM SELECTION (3 RECOMMENDED + ALL 10) =====================
  const visibleTeams = showAllTeams
    ? TEAMS
    : TEAMS.filter((t) => RECOMMENDED_IDS.includes(t.id));
  const selectedDef = TEAMS.find((t) => t.id === selectedTeamId) ?? TEAMS[9];
  const selectedAlien = ORIGINAL_ALIENS[selectedDef.id];
  const isDent = selectedDef.level === 10;

  const badgeText = (lvl: number) => {
    if (lvl === 1) return { label: 'RECOMENDADA • FÁCIL', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60' };
    if (lvl === 4) return { label: 'RECOMENDADA • EQUILIBRADO', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/60' };
    if (lvl === 10) return { label: 'HARDCORE • PERSONALIZÁVEL', cls: 'bg-red-500/20 text-red-300 border-red-500/60' };
    return null;
  };

  return (
    <div className="w-screen h-screen bg-[#090a0f] text-zinc-100 flex flex-col overflow-hidden">
      <header className="px-5 py-3.5 bg-[#0d0f17] border-b border-orange-500/35 flex items-center justify-between gap-3 shrink-0">
        <div>
          <div className="text-xs font-mono text-orange-400 uppercase tracking-widest">
            NOVO JOGO • ESCOLHA SEU MAGNATA ALIENÍGENA
          </div>
          <h2 className="text-xl font-black text-white">
            SELEÇÃO DE EQUIPE (10 NÍVEIS DE DIFICULDADE)
          </h2>
        </div>
        <button
          onClick={() => {
            musicEngine.playMenuBlip();
            setStep('title');
          }}
          className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-mono text-zinc-300 flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Voltar
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-5">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-zinc-400">
              Dinheiro e Fama iniciais escalam pelo nível — toda economia do jogo é movida a <strong className="text-cyan-300">FAMA</strong>!
            </span>
            <button
              onClick={() => {
                musicEngine.playMenuBlip();
                setShowAllTeams((v) => !v);
              }}
              className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-orange-500/50 text-orange-300 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {showAllTeams ? (
                <>
                  <ChevronUp className="w-4 h-4" /> Mostrar só as 3 Recomendadas
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" /> Expandir todas as 10 Equipes
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {visibleTeams.map((team) => {
              const alien = ORIGINAL_ALIENS[team.id];
              const isSelected = team.id === selectedTeamId;
              const cash = BALANCE_CONFIG.startingCashByLevel[team.level];
              const fame = BALANCE_CONFIG.startingFameByLevel[team.level];
              const slots = BALANCE_CONFIG.startingSlotsByLevel[team.level];
              const badge = badgeText(team.level);

              return (
                <button
                  key={team.id}
                  onClick={() => {
                    musicEngine.playMenuBlip();
                    setSelectedTeamId(team.id);
                  }}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#171320] border-orange-400 ring-2 ring-orange-500/40 shadow-[0_0_24px_rgba(255,107,0,0.2)]'
                      : 'bg-[#0e1018] border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <AlienPortrait
                          seed={alien.portraitSeed}
                          skinColor={alien.skinColor}
                          accentColor={alien.accentColor}
                          size={56}
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: team.primaryColor, border: `1px solid ${team.accentColor}` }}
                            />
                            <span className="text-[11px] font-mono text-zinc-400 font-bold">
                              {team.code} • NÍVEL {team.level}/10
                            </span>
                          </div>
                          <div className="text-base font-black text-white leading-tight mt-0.5">
                            {team.name}
                          </div>
                          <div className="text-[11px] font-mono text-orange-300">{alien.name}</div>
                        </div>
                      </div>
                    </div>

                    {badge && (
                      <div className={`inline-block mt-2.5 px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${badge.cls}`}>
                        {badge.label}
                      </div>
                    )}

                    <p className="text-xs text-zinc-400 mt-2 leading-snug">{team.vibe}</p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-zinc-800/80 font-mono text-[11px]">
                    {/* Visual Difficulty Bar 1..10 */}
                    <div>
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                        <span>DIFICULDADE</span>
                        <span className={team.level >= 8 ? 'text-red-400 font-bold' : team.level <= 3 ? 'text-emerald-400 font-bold' : 'text-yellow-300 font-bold'}>
                          {team.level}/10
                        </span>
                      </div>
                      <div className="grid grid-cols-10 gap-0.5 h-2">
                        {Array.from({ length: 10 }, (_, idx) => (
                          <div
                            key={idx}
                            className={`rounded-sm ${
                              idx < team.level
                                ? team.level >= 8
                                  ? 'bg-red-500'
                                  : team.level <= 3
                                    ? 'bg-emerald-500'
                                    : 'bg-amber-400'
                                : 'bg-zinc-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="bg-zinc-950 rounded p-1.5 border border-zinc-800">
                        <div className="text-[9px] text-zinc-500">CAIXA</div>
                        <div className="text-emerald-400 font-bold">₵{cash.toLocaleString('pt-BR')}</div>
                      </div>
                      <div className="bg-zinc-950 rounded p-1.5 border border-zinc-800">
                        <div className="text-[9px] text-zinc-500">FAMA</div>
                        <div className="text-cyan-300 font-bold">{fame}</div>
                      </div>
                      <div className="bg-zinc-950 rounded p-1.5 border border-zinc-800">
                        <div className="text-[9px] text-zinc-500">GARAGEM</div>
                        <div className="text-yellow-300 font-bold">{slots} carro{slots > 1 ? 's' : ''}</div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Exclusive Level 10 Dent Garage Customizer */}
          {isDent && (
            <div className="p-4 rounded-xl bg-yellow-950/20 border border-yellow-500/50 space-y-3 font-mono text-xs">
              <div className="text-yellow-300 font-black uppercase">
                🔧 PERSONALIZAÇÃO EXCLUSIVA — NÍVEL 10 (JORNADA DO HERÓI)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">NOME DA SUA EQUIPE</span>
                  <input
                    value={dentName}
                    onChange={(e) => setDentName(e.target.value)}
                    maxLength={24}
                    className="w-full px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">SIGLA (3 LETRAS)</span>
                  <input
                    value={dentCode}
                    onChange={(e) => setDentCode(e.target.value.toUpperCase().slice(0, 3))}
                    maxLength={3}
                    className="w-full px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-white uppercase"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">COR PRINCIPAL</span>
                  <input
                    type="color"
                    value={dentPrimary}
                    onChange={(e) => setDentPrimary(e.target.value)}
                    className="w-full h-9 rounded bg-zinc-950 border border-zinc-700 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">COR DETALHE</span>
                  <input
                    type="color"
                    value={dentAccent}
                    onChange={(e) => setDentAccent(e.target.value)}
                    className="w-full h-9 rounded bg-zinc-950 border border-zinc-700 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Confirm Bar */}
          <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 font-mono text-xs">
              <AlienPortrait
                seed={selectedAlien.portraitSeed}
                skinColor={selectedAlien.skinColor}
                accentColor={selectedAlien.accentColor}
                size={46}
              />
              <div>
                <div className="text-white font-black">
                  {isDent ? dentName || 'Dent Garage' : selectedDef.name} ({isDent ? dentCode || 'DNT' : selectedDef.code})
                </div>
                <div className="text-zinc-400 text-[11px]">
                  Nível {selectedDef.level} • Caixa ₵{BALANCE_CONFIG.startingCashByLevel[selectedDef.level].toLocaleString('pt-BR')} • Fama {BALANCE_CONFIG.startingFameByLevel[selectedDef.level]}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                musicEngine.playMenuConfirm();
                onStartNewCareer({
                  playerTeamId: selectedDef.id,
                  customDentName: isDent ? dentName : undefined,
                  customDentCode: isDent ? dentCode : undefined,
                  customDentPrimary: isDent ? dentPrimary : undefined,
                  customDentAccent: isDent ? dentAccent : undefined,
                });
              }}
              className="px-6 py-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-mono font-black text-xs uppercase tracking-wider shadow-[0_0_24px_rgba(255,107,0,0.4)] cursor-pointer"
            >
              ASSUMIR EQUIPE E ABRIR MERCADO →
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
