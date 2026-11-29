import React, { useEffect } from 'react';
import { Command } from 'cmdk';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  Download,
  GraduationCap,
  Home,
  Link2,
  Moon,
  Palette,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { LookTheme, TabId } from '../types';
import { LOOK_CATALOG } from '../data/looks';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  isDarkActive: boolean;
  currentLook: LookTheme;
  onNavigate: (tab: TabId) => void;
  onToggleDarkMode: () => void;
  onSelectLook: (look: LookTheme) => void;
  onShuffleLook: () => void;
  onAddTask: () => void;
  onExportBackup: () => void;
}

const NAV_COMMANDS: { id: TabId; label: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
  { id: 'home', label: 'Go to Home', icon: Home },
  { id: 'agenda', label: 'Go to Agenda', icon: Calendar },
  { id: 'study', label: 'Go to Study', icon: BookOpen },
  { id: 'courses', label: 'Go to Courses', icon: GraduationCap },
  { id: 'tasks', label: 'Go to Tasks', icon: CheckSquare },
  { id: 'ai', label: 'Go to AI Brief', icon: Sparkles },
  { id: 'sync', label: 'Go to Sync', icon: Link2 },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  isDarkActive,
  currentLook,
  onNavigate,
  onToggleDarkMode,
  onSelectLook,
  onShuffleLook,
  onAddTask,
  onExportBackup,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const runAndClose = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="cmdk-backdrop fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Command label="Command palette" className="cmdk-panel w-full max-w-[520px] overflow-hidden rounded-[20px] border">
        <div className="cmdk-input-wrap flex items-center gap-2.5 px-4 border-b">
          <Search size={15} strokeWidth={2} style={{ color: 'var(--ink-muted)' }} />
          <Command.Input
            autoFocus
            placeholder="Search commands..."
            className="cmdk-input w-full py-3.5 text-[15px] bg-transparent outline-none"
          />
          <kbd
            className="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-muted)',
              backgroundColor: 'var(--bg-subtle)',
            }}
          >
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="sm:hidden pressable inline-flex items-center justify-center w-8 h-8 rounded-full shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
          >
            <X size={14} strokeWidth={2.25} />
          </button>
        </div>

        <Command.List className="cmdk-list max-h-[60vh] overflow-y-auto p-2">
          <Command.Empty className="py-8 text-center text-[13px]" style={{ color: 'var(--ink-muted)' }}>
            No matching commands.
          </Command.Empty>

          <Command.Group heading="Actions" className="cmdk-group">
            <Command.Item onSelect={() => runAndClose(onAddTask)} className="cmdk-item">
              <Plus size={15} strokeWidth={2} />
              <span>Add task</span>
            </Command.Item>
            <Command.Item onSelect={() => runAndClose(onExportBackup)} className="cmdk-item">
              <Download size={15} strokeWidth={2} />
              <span>Export backup (.json)</span>
            </Command.Item>
            <Command.Item onSelect={() => runAndClose(onToggleDarkMode)} className="cmdk-item">
              {isDarkActive ? <Sun size={15} strokeWidth={2} /> : <Moon size={15} strokeWidth={2} />}
              <span>{isDarkActive ? 'Switch to light mode' : 'Toggle dark mode'}</span>
            </Command.Item>
            <Command.Item onSelect={() => runAndClose(onShuffleLook)} className="cmdk-item">
              <Shuffle size={15} strokeWidth={2} />
              <span>Shuffle theme</span>
            </Command.Item>
          </Command.Group>

          <Command.Group heading="Navigation" className="cmdk-group">
            {NAV_COMMANDS.map((item) => {
              const Icon = item.icon;
              return (
                <Command.Item
                  key={item.id}
                  onSelect={() => runAndClose(() => onNavigate(item.id))}
                  className="cmdk-item"
                >
                  <Icon size={15} strokeWidth={2} />
                  <span>{item.label}</span>
                </Command.Item>
              );
            })}
          </Command.Group>

          <Command.Group heading="Themes" className="cmdk-group">
            {LOOK_CATALOG.map((look) => (
              <Command.Item
                key={look.id}
                value={`Theme ${look.label} ${look.tagline}`}
                onSelect={() => runAndClose(() => onSelectLook(look.id))}
                className="cmdk-item justify-between"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Palette size={15} strokeWidth={2} />
                  <span>Theme: {look.label}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {currentLook === look.id && (
                    <span className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                      Active
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    {look.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-2.5 h-2.5 rounded-full border"
                        style={{ backgroundColor: hex, borderColor: 'var(--border-hairline)' }}
                      />
                    ))}
                  </span>
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
};
