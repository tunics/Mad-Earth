export type LocaleId = 'pt-BR' | 'en';

export interface LocaleMeta {
  id: LocaleId;
  shortLabel: string;
  nativeLabel: string;
  htmlLang: string;
}

export type VoiceGroup = 'narrator' | 'commentator' | 'teams' | 'titles' | 'radio';

export type TranslationParams = Record<string, string | number>;
