import { titleForm, titleKey } from './titleForms';
import { formatDriverNames } from './data';
import { canFitEngine, defaultModel, isModel, MODELS, modelLabel } from './carCatalog';
import type { CareerState } from './careerTypes';

const STORAGE_KEY = 'mad_earth_career_save_v1';

export function hasCareerSave(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveCareerToLocalStorage(state: CareerState): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadCareerFromLocalStorage(): CareerState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || typeof parsed.saveVersion !== 'number' || !parsed.playerTeamId || !parsed.worldHumans) {
      return null;
    }
    return migrateCareerSave(parsed);
  } catch {
    return null;
  }
}

export function clearCareerSave(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function exportCareerJson(state: CareerState): string {
  return JSON.stringify(state, null, 2);
}

export function importCareerJson(raw: string): CareerState | null {
  try {
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || typeof parsed.saveVersion !== 'number' || !parsed.playerTeamId || !Array.isArray(parsed.teams)) {
      return null;
    }
    return migrateCareerSave(parsed);
  } catch {
    return null;
  }
}

function migrateCareerSave(parsed: CareerState): CareerState {
  if (!Array.isArray(parsed.leagueNews)) {
    parsed.leagueNews = [];
  }
  if (parsed.franchiseAuction === undefined) {
    parsed.franchiseAuction = null;
  }
  if (parsed.pendingBet === undefined) {
    parsed.pendingBet = null;
  }
  if (parsed.lastSeasonSummary === undefined) {
    parsed.lastSeasonSummary = null;
  }
  if (parsed.gameOverReason === undefined) {
    parsed.gameOverReason = null;
  }
  if (parsed.lastOffseasonLog) {
    if (!Array.isArray(parsed.lastOffseasonLog.malnutritionDeaths)) {
      parsed.lastOffseasonLog.malnutritionDeaths = [];
    }
    if (typeof parsed.lastOffseasonLog.deathsTotal !== 'number') {
      parsed.lastOffseasonLog.deathsTotal = parsed.lastOffseasonLog.newRookiesCount ?? 0;
    }
    if (typeof parsed.lastOffseasonLog.avgActiveGridPP !== 'number') {
      parsed.lastOffseasonLog.avgActiveGridPP = 28;
    }
    if (parsed.lastOffseasonLog.rareHumanName === undefined) {
      parsed.lastOffseasonLog.rareHumanName = null;
    }
    if (parsed.lastOffseasonLog.rareHumanPP === undefined) {
      parsed.lastOffseasonLog.rareHumanPP = null;
    }
  }
  // Migrate legacy Top-3 AuctionState to new 3-Phase AuctionState cleanly!
  if (parsed.auction && !('stage' in parsed.auction)) {
    const legacy = parsed.auction as unknown as {
      finished?: boolean;
      humanIds?: string[];
      activeListingIndex?: number;
      currentBid?: number;
      highestBidderTeamId?: string | null;
      passedTeamIds?: string[];
      playerPassed?: boolean;
      log?: string[];
    };
    const firstId = legacy.humanIds?.[legacy.activeListingIndex ?? 0];
    const h = firstId ? parsed.worldHumans[firstId] : null;
    if (legacy.finished || !firstId || !h) {
      parsed.auction = {
        stage: 'done',
        activeLot: null,
        aiOfferQueue: [],
        playerAuctionedHumanIds: [],
        currentBid: 0,
        highestBidderTeamId: null,
        passedTeamIds: [],
        playerPassed: false,
        lotFinished: true,
        lotResult: 'failed',
        lastWinnerName: null,
        round: 1,
        log: legacy.log ?? [],
        finished: true,
      };
    } else {
      parsed.auction = {
        stage: 'rare_rookie',
        activeLot: {
          humanId: firstId,
          sellerTeamId: null,
          sellerLabel: 'Safra Galáctica (Fenômeno Raro)',
          isRareFenomeno: true,
          startingBid: legacy.currentBid ?? 800,
        },
        aiOfferQueue: [],
        playerAuctionedHumanIds: [],
        currentBid: legacy.currentBid ?? 800,
        highestBidderTeamId: legacy.highestBidderTeamId ?? null,
        passedTeamIds: legacy.passedTeamIds ?? [],
        playerPassed: legacy.playerPassed ?? false,
        lotFinished: false,
        lotResult: 'pending',
        lastWinnerName: null,
        round: 1,
        log: legacy.log ?? [],
        finished: false,
      };
      // Unmark other legacy auction listings so they appear in direct market
      for (const l of parsed.marketListings) {
        if (l.isAuction && l.humanId !== firstId) {
          l.isAuction = false;
        }
      }
    }
  }
  for (const t of parsed.teams) {
    for (const car of t.cars) {
      if (!isModel(car.modelId) || MODELS[car.modelId].archetype !== car.archetype) {
        car.modelId = defaultModel(car.archetype, t.teamId, car.id);
        car.legacyModelChoice = t.teamId === parsed.playerTeamId && car.archetype === 'showcar';
      }
      car.label = modelLabel(car.modelId, car.id);
      if (!canFitEngine(car.modelId, car.upgrades.engine, car.engineOverrides)) {
        throw new Error('Invalid engine configuration');
      }
    }
    if (!t.facilities) {
      t.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
    }
    if (typeof t.receivedStarterMechanic !== 'boolean') {
      t.receivedStarterMechanic = t.allTimeRaces > 0 || t.cars.length > 0;
    }
  }
  parsed.usedTitles=(parsed.usedTitles??[]).map(titleKey);
  for (const h of Object.values(parsed.worldHumans)) {
    if(h.profile.earnedTitle){
      const p=h.profile;
      p.earnedTitle=titleForm(h.profile.earnedTitle,p);
      Object.assign(p,formatDriverNames(p.firstName,p.lastName,p.earnedTitle));
    }
    if (typeof h.roleLockedUntilNextRace !== 'boolean') {
      h.roleLockedUntilNextRace = false;
    }
    if (h.bestPosition === undefined) {
      h.bestPosition = h.wins > 0 ? 1 : h.podiums > 0 ? 3 : null;
    }
    if (typeof h.cheapRationRaces !== 'number') {
      h.cheapRationRaces = 0;
    }
    if (h.malnutritionStage === undefined) {
      h.malnutritionStage = 0;
    }
    if (h.earnedTitleCategory === undefined) {
      h.earnedTitleCategory = h.profile.earnedTitle
        ? h.championshipSeasons.length >= 10
          ? 'legend'
          : h.championshipSeasons.length > 0
            ? 'champion'
            : h.kills >= 4
              ? 'killer'
              : 'survivor'
        : null;
    }
    if (!Array.isArray(h.earnedTitleHistory)) {
      h.earnedTitleHistory = [];
    }
    if (typeof h.seasonsWithoutWin !== 'number') {
      h.seasonsWithoutWin = 0;
    }
    if (typeof h.everFinishedSeasonTop5 !== 'boolean') {
      h.everFinishedSeasonTop5 = h.championshipSeasons.length > 0 || h.wins > 0;
    }
    if (typeof h.totalShowmanCount !== 'number') {
      h.totalShowmanCount = h.seasonShowmanCount ?? 0;
    }
    if (typeof h.rebuildsCompleted !== 'number') {
      h.rebuildsCompleted = 0;
    }
    if (typeof h.fameHypeSeason !== 'number') {
      h.fameHypeSeason = 0;
    }
  }
  return parsed;
}
