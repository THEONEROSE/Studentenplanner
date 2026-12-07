import { Check, Palette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Messages } from '../core/i18n/index.ts';
import { THEMES, type Theme } from '../core/types.ts';

/** Header button with a small menu of themes. Each swatch renders in its own theme's colours via data-theme. */
export function ThemePicker({ theme, setTheme, t }: { theme: Theme; setTheme: (theme: Theme) => void; t: Messages }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!(e.target instanceof Node && box.current?.contains(e.target) === true)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button type="button" className="btn btn-quiet max-sm:w-[38px] max-sm:px-0" aria-expanded={open} aria-haspopup="true" onClick={() => { setOpen(!open); }}>
        <Palette size={15} /><span className="max-sm:sr-only">{t.app.theme}</span>
      </button>
      {open && (
        <div role="radiogroup" aria-label={t.app.theme} className="theme-menu card">
          {THEMES.map((th) => (
            <button key={th} type="button" role="radio" aria-checked={th === theme} onClick={() => { setTheme(th); setOpen(false); }}>
              <span className="swatch" data-theme={th}><span /></span>
              <span className="flex-1 text-left">{t.themes[th]}</span>
              {th === theme && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
