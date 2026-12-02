import { LookTheme } from '../types';

export interface LookMeta {
  id: LookTheme;
  label: string;
  tagline: string;
  swatches: [string, string, string];
  isDark: boolean;
}

export const LOOK_CATALOG: LookMeta[] = [
  {
    id: 'natural',
    label: 'iOS 27',
    tagline: 'Apple system light & dark',
    swatches: ['#f2f2f7', '#0071e3', '#000000'],
    isDark: false,
  },
  {
    id: 'noir',
    label: 'Noir',
    tagline: 'Obsidian & gold',
    swatches: ['#0d0e0d', '#d8b76a', '#f4efe4'],
    isDark: true,
  },
  {
    id: 'notebook',
    label: 'Notebook',
    tagline: 'Dot-grid & washi tape',
    swatches: ['#faf6eb', '#b5e4cf', '#26231e'],
    isDark: false,
  },
  {
    id: 'editorial',
    label: 'Editorial',
    tagline: 'Forest green & gold',
    swatches: ['#10201a', '#d8b76a', '#f4efe4'],
    isDark: true,
  },
  {
    id: 'japandi',
    label: 'Japandi',
    tagline: 'Stone, moss & clay',
    swatches: ['#f2eee6', '#4a6b53', '#a15a42'],
    isDark: false,
  },
  {
    id: 'riviera',
    label: 'Riviera',
    tagline: 'Porcelain & cobalt',
    swatches: ['#f5f9fd', '#1d4ed8', '#38bdf8'],
    isDark: false,
  },
  {
    id: 'seventies',
    label: 'Seventies',
    tagline: 'Oatmeal & sienna',
    swatches: ['#f6ecda', '#c24a24', '#4e6b44'],
    isDark: false,
  },
  {
    id: 'arcade',
    label: 'Arcade',
    tagline: 'Midnight & cyan',
    swatches: ['#0b0e17', '#38bdf8', '#f472b6'],
    isDark: true,
  },
];

export function getLookMeta(look: LookTheme): LookMeta {
  return LOOK_CATALOG.find((l) => l.id === look) ?? LOOK_CATALOG[0];
}

export function getRandomOtherLook(current: LookTheme): LookTheme {
  const others = LOOK_CATALOG.filter((l) => l.id !== current);
  return others[Math.floor(Math.random() * others.length)].id;
}
