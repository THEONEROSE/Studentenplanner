import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Moon,
  RefreshCw,
  RotateCcw,
  Settings,
  Shuffle,
  Sun,
  X,
} from 'lucide-react';
import { LOOK_CATALOG } from '../data/looks';
import { LookTheme } from '../types';

const EXIT_MS = 160;

interface SettingsMenuProps {
  userName: string;
  currentLook: LookTheme;
  isDarkActive: boolean;
  isRefreshing: boolean;
  reduceMotion: boolean;
  isMac: boolean;
  onRename: (name: string) => void;
  onSetDarkMode: (dark: boolean) => void;
  onSelectLook: (look: LookTheme) => void;
  onShuffleLook: () => void;
  onRefresh: () => void;
  onExportBackup: () => void;
  onClearData: () => void;
  onToggleReduceMotion: () => void;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="px-1 mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em]"
      style={{ color: 'var(--ink-muted)' }}
    >
      {children}
    </p>
  );
}

export function SettingsMenu(props: SettingsMenuProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [nameDraft, setNameDraft] = useState(props.userName);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);

  const show = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setNameDraft(props.userName);
    setClosing(false);
    setMounted(true);
    setOpen(true);
  };

  const hide = (restoreFocus = false) => {
    if (!open) return;
    setOpen(false);
    setClosing(true);
    const delay = props.reduceMotion ? 0 : EXIT_MS;
    closeTimer.current = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, delay);
    if (restoreFocus) triggerRef.current?.focus();
  };

  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) hide();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide(true);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const commitName = () => {
    const trimmed = nameDraft.trim().slice(0, 40);
    if (trimmed && trimmed !== props.userName) props.onRename(trimmed);
    else setNameDraft(props.userName);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Settings"
        title="Settings"
        onClick={() => (open ? hide() : show())}
        className="pressable header-control inline-flex items-center justify-center w-[38px] h-[38px] rounded-full border cursor-pointer"
        style={{
          backgroundColor: open ? 'var(--bg-subtle)' : 'var(--bg-card)',
          borderColor: open ? 'var(--border-strong)' : 'var(--border-hairline)',
          color: 'var(--ink-primary)',
        }}
      >
        <Settings size={15} strokeWidth={2} className="settings-cog" data-open={open} />
      </button>

      {mounted && (
        <div
          role="dialog"
          aria-label="Settings"
          data-state={closing ? 'closed' : 'open'}
          className="menu-pop absolute right-0 mt-2 w-[min(348px,calc(100vw-2rem))] max-h-[calc(100dvh-15rem)] sm:max-h-[min(640px,calc(100dvh-9rem))] overflow-y-auto p-3 rounded-[20px] border z-50"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.18), var(--shadow-card)',
          }}
        >
          <div className="flex items-center justify-between px-1 pb-2.5">
            <span className="text-[14px] font-extrabold tracking-[-0.01em]">Settings</span>
            <button
              type="button"
              onClick={() => hide(true)}
              aria-label="Close settings"
              className="pressable inline-flex items-center justify-center w-7 h-7 rounded-full cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
            >
              <X size={13} strokeWidth={2.25} />
            </button>
          </div>

          {/* Profile */}
          <section className="menu-item-in" style={{ '--i': 0 } as React.CSSProperties}>
            <SectionLabel>Profile</SectionLabel>
            <label className="block px-1">
              <span className="sr-only">Your name</span>
              <input
                type="text"
                value={nameDraft}
                maxLength={40}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitName();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                placeholder="Your name"
                className="w-full px-3 py-2 rounded-[12px] border text-[13px] font-semibold bg-transparent outline-none focus-visible:ring-2"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              />
            </label>
          </section>

          {/* Appearance */}
          <section className="mt-4 menu-item-in" style={{ '--i': 1 } as React.CSSProperties}>
            <SectionLabel>Appearance</SectionLabel>
            <div
              role="radiogroup"
              aria-label="Light or dark mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-[12px]"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              {[
                { dark: false, label: 'Light', Icon: Sun },
                { dark: true, label: 'Dark', Icon: Moon },
              ].map(({ dark, label, Icon }) => {
                const active = props.isDarkActive === dark;
                return (
                  <button
                    key={label}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => props.onSetDarkMode(dark)}
                    className="pressable inline-flex items-center justify-center gap-1.5 py-1.5 rounded-[9px] text-[12.5px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-card)' : 'transparent',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                      boxShadow: active ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                    }}
                  >
                    <Icon size={13} strokeWidth={2.25} />
                    {label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Themes */}
          <section className="mt-4 menu-item-in" style={{ '--i': 2 } as React.CSSProperties}>
            <div className="flex items-center justify-between">
              <SectionLabel>Theme</SectionLabel>
              <button
                type="button"
                onClick={props.onShuffleLook}
                className="pressable pressable-link inline-flex items-center gap-1 mb-1.5 text-[11.5px] font-bold cursor-pointer"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <Shuffle size={11} strokeWidth={2.25} />
                Shuffle
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LOOK_CATALOG.map((look) => {
                const active = props.currentLook === look.id;
                return (
                  <button
                    key={look.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => props.onSelectLook(look.id as LookTheme)}
                    className="pressable flex items-start justify-between gap-2 p-2.5 rounded-[12px] border text-left cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                      borderColor: active ? 'var(--border-strong)' : 'var(--border-hairline)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-bold">{look.label}</span>
                        {active && <Check size={12} strokeWidth={2.5} />}
                      </div>
                      <p className="text-[10.5px] mt-0.5 truncate" style={{ color: 'var(--ink-muted)' }}>
                        {look.tagline}
                      </p>
                      <div className="flex items-center gap-1 mt-1.5">
                        {look.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-3.5 h-3.5 rounded-full border"
                            style={{ backgroundColor: hex, borderColor: 'var(--border-hairline)' }}
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accessibility */}
          <section className="mt-4 menu-item-in" style={{ '--i': 3 } as React.CSSProperties}>
            <SectionLabel>Accessibility</SectionLabel>
            <button
              type="button"
              role="switch"
              aria-checked={props.reduceMotion}
              onClick={props.onToggleReduceMotion}
              className="pressable w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] border text-left cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span>
                <span className="block text-[12.5px] font-bold">Reduce motion</span>
                <span className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Turn off fades, lifts and slides
                </span>
              </span>
              <span
                aria-hidden="true"
                className="switch-track shrink-0"
                data-on={props.reduceMotion}
              >
                <span className="switch-thumb" />
              </span>
            </button>
          </section>

          {/* Data */}
          <section className="mt-4 menu-item-in" style={{ '--i': 4 } as React.CSSProperties}>
            <SectionLabel>Data</SectionLabel>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={props.onRefresh}
                className="pressable inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] border text-[12px] font-bold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
              >
                <RefreshCw size={12} strokeWidth={2.25} className={props.isRefreshing ? 'animate-spin' : ''} />
                Refresh
              </button>
              <button
                type="button"
                onClick={props.onExportBackup}
                className="pressable inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] border text-[12px] font-bold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
              >
                <Download size={12} strokeWidth={2.25} />
                Export backup
              </button>
              <button
                type="button"
                onClick={() => {
                  hide();
                  props.onClearData();
                }}
                className="pressable col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] border text-[12px] font-bold cursor-pointer"
                style={{ borderColor: 'var(--tint-rose-border)', color: 'var(--tint-rose-ink)' }}
              >
                <RotateCcw size={12} strokeWidth={2.25} />
                Clear all data
              </button>
            </div>
          </section>

          <p className="mt-3.5 px-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Tip: press <kbd className="font-sans font-bold">{props.isMac ? '⌘K' : 'Ctrl+K'}</kbd> for quick
            commands.
          </p>
        </div>
      )}
    </div>
  );
}
