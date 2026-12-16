import { useSyncExternalStore } from 'react';
import ptBR from './locales/pt-BR.json';
import en from './locales/en.json';
import type { LocaleId, LocaleMeta, TranslationParams, VoiceGroup } from './types';

export type { LocaleId, LocaleMeta, TranslationParams, VoiceGroup };

const STORAGE_KEY = 'mad_earth_locale';
const DEFAULT_LOCALE: LocaleId = 'pt-BR';

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { id: 'pt-BR', shortLabel: 'PT', nativeLabel: 'Português (BR)', htmlLang: 'pt-BR' },
  { id: 'en', shortLabel: 'EN', nativeLabel: 'English', htmlLang: 'en' },
];

type NestedDict = { [key: string]: string | NestedDict };

const DICTS: Record<LocaleId, NestedDict> = {
  'pt-BR': ptBR as NestedDict,
  en: en as NestedDict,
};

const listeners = new Set<() => void>();

function isValidLocale(val: string | null | undefined): val is LocaleId {
  return val === 'pt-BR' || val === 'en';
}

function readInitialLocale(): LocaleId {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isValidLocale(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCALE;
}

let currentLocale: LocaleId = readInitialLocale();

if (typeof document !== 'undefined') {
  document.documentElement.lang = currentLocale;
}

export function getLocale(): LocaleId {
  return currentLocale;
}

export function getLocaleMeta(locale: LocaleId = currentLocale): LocaleMeta {
  return SUPPORTED_LOCALES.find((l) => l.id === locale) ?? SUPPORTED_LOCALES[0];
}

export function setLocale(next: LocaleId): void {
  if (!isValidLocale(next) || next === currentLocale) return;
  currentLocale = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
  }
  listeners.forEach((fn) => fn());
}

export function cycleLocale(): LocaleId {
  const idx = SUPPORTED_LOCALES.findIndex((l) => l.id === currentLocale);
  const next = SUPPORTED_LOCALES[(idx + 1) % SUPPORTED_LOCALES.length].id;
  setLocale(next);
  return next;
}

function lookupPath(dict: NestedDict, key: string): string | null {
  const parts = key.split('.');
  let cur: string | NestedDict | undefined = dict;
  for (const part of parts) {
    if (!cur || typeof cur === 'string') return null;
    cur = cur[part];
  }
  return typeof cur === 'string' ? cur : null;
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) =>
    params[k] !== undefined ? String(params[k]) : `{{${k}}}`
  );
}

/**
 * Translates a dot-separated key (e.g. "race.overviewCamera") using the active locale,
 * falling back to pt-BR and finally to the key itself if missing.
 */
export function t(key: string, params?: TranslationParams, locale: LocaleId = currentLocale): string {
  const found =
    lookupPath(DICTS[locale], key) ??
    (locale !== DEFAULT_LOCALE ? lookupPath(DICTS[DEFAULT_LOCALE], key) : null);
  return found !== null ? interpolate(found, params) : key;
}

/**
 * Resolves a localized voice clip URL inside `game/public/audio/voice/{locale}/{group}/{clipId}.{ext}`.
 */
export function resolveVoiceUrl(
  group: VoiceGroup,
  clipId: string,
  ext: 'ogg' | 'mp3' | 'wav' = 'ogg',
  locale: LocaleId = currentLocale
): string {
  return `./audio/voice/${locale}/${group}/${clipId}.${ext}`;
}

/**
 * Returns candidate URLs in priority order (.ogg -> .mp3) for the active locale,
 * with optional fallback to default locale (pt-BR) when an EN dub clip is not yet recorded.
 */
export function resolveVoiceCandidates(
  group: VoiceGroup,
  clipId: string,
  allowDefaultLocaleFallback = true,
  locale: LocaleId = currentLocale
): string[] {
  const urls = [
    resolveVoiceUrl(group, clipId, 'ogg', locale),
    resolveVoiceUrl(group, clipId, 'mp3', locale),
  ];
  if (allowDefaultLocaleFallback && locale !== DEFAULT_LOCALE) {
    urls.push(
      resolveVoiceUrl(group, clipId, 'ogg', DEFAULT_LOCALE),
      resolveVoiceUrl(group, clipId, 'mp3', DEFAULT_LOCALE)
    );
  }
  return urls;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * React hook for reactive i18n anywhere in the app (menus, race HUD, modals).
 */
export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, () => DEFAULT_LOCALE);
  return {
    locale,
    localeMeta: getLocaleMeta(locale),
    setLocale,
    cycleLocale,
    t: (key: string, params?: TranslationParams) => t(key, params, locale),
  };
}
