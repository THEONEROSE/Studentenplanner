import { DashboardState } from '../types';

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return formatISODate(d);
}

export const DAILY_QUOTES = [
  {
    text: 'Kleine, gefocuste studieblokken werken elke week beter dan op het laatste moment blokken.',
    source: 'Dagfocus',
  },
  {
    text: 'Rust in je hoofd begint bij de 3 belangrijkste schooltaken voor vandaag kiezen.',
    source: 'Ochtendprincipe',
  },
  {
    text: 'Werk eerst je lastigste opdracht af zolang je energie nog hoog is.',
    source: 'Studietip',
  },
  {
    text: 'Small, protected blocks of deep work beat last-minute marathons every single week.',
    source: 'Daily Focus',
  },
];

export function createSeedState(): DashboardState {
  return {
    userName: 'Student',
    semesterLabel: 'Schooljaar 2026–2027',
    look: 'natural',
    darkMode: false,
    quoteIndex: 0,
    studyStreakDays: 0,
    focusMinutesToday: 0,
    courses: [],
    events: [],
    tasks: [],
    exams: [],
    notes: [],
    aiSettings: {
      selectedModelOptionId: 'local-brief',
      customModelId: '',
      ollamaUrl: 'http://localhost:11434',
      apiKeys: {},
    },
    aiMessages: [],
    syncSettings: {
      googleClientId: '',
      googleCalendarId: 'primary',
      googleIcsUrl: '',
      googleConnected: false,
      microsoftClientId: '',
      microsoftTenantId: 'common',
      outlookIcsUrl: '',
      microsoftConnected: false,
      portaalIcsUrl: '',
      canvasIcsUrl: '',
      mytimetableUniversity: '',
      mytimetableIcsUrl: '',
    },
  };
}
