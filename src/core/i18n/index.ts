import { en, type Messages } from './en.ts';
import { nl } from './nl.ts';

export const LANGS = ['en', 'nl'] as const;
export type Lang = (typeof LANGS)[number];
export type { Messages };

const MESSAGES: Record<Lang, Messages> = { en, nl };
export const msg = (lang: Lang): Messages => MESSAGES[lang];
