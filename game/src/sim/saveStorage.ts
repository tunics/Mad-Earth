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
  for (const t of parsed.teams) {
    if (!t.facilities) {
      t.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
    }
  }
  for (const h of Object.values(parsed.worldHumans)) {
    if (typeof h.roleLockedUntilNextRace !== 'boolean') {
      h.roleLockedUntilNextRace = false;
    }
    if (h.bestPosition === undefined) {
      h.bestPosition = h.wins > 0 ? 1 : h.podiums > 0 ? 3 : null;
    }
  }
  return parsed;
}
