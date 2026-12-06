import { useState } from 'react';
import { KEY_HINTS, MODELS, askAI, findModel, type ApiKeys } from '../core/ai.ts';
import { clockTime } from '../core/time.ts';
import type { ChatMessage } from '../core/types.ts';
import { Empty, Section, onForm, type ViewProps } from './ui.tsx';

/** Answers use **bold** for emphasis; render just that, everything else stays plain text. */
const Rich = ({ text }: { text: string }) => <>{text.split(/\*\*([^*]+)\*\*/g).map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}</>;

export function AIBriefView({ state, update, keys, setKeys }: ViewProps & { keys: ApiKeys; setKeys: (k: ApiKeys) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const model = findModel(state.ai.modelId);
  const setAI = (patch: Partial<typeof state.ai>) => { update((s) => ({ ...s, ai: { ...s.ai, ...patch } })); };

  const ask = async (prompt: string) => {
    setBusy(true);
    setError('');
    try {
      const answer = await askAI(prompt, state, keys);
      const timestamp = clockTime(new Date());
      const pair: ChatMessage[] = [
        { id: crypto.randomUUID(), role: 'user', content: prompt || 'Daily brief', timestamp },
        { id: crypto.randomUUID(), role: 'assistant', content: answer.text, modelLabel: answer.label, timestamp },
      ];
      update((s) => ({ ...s, messages: [...s.messages, ...pair].slice(-100) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Section title="AI Brief" action={state.messages.length > 0 && <button type="button" className="btn btn-quiet" onClick={() => { update((s) => ({ ...s, messages: [] })); }}>Clear</button>}>
        <div aria-live="polite" className="grid gap-3">
          {state.messages.map((m) => (
            <div key={m.id} className={`rounded-2xl p-3 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'tint-sky justify-self-end' : 'bg-[var(--subtle)]'}`}>
              <Rich text={m.content} />
              {m.modelLabel && <p className="muted mt-1 text-xs">{m.modelLabel} · {m.timestamp}</p>}
            </div>
          ))}
          {state.messages.length === 0 && <Empty>Ask for your daily brief, a revision plan or how to use a free window.</Empty>}
          {error && <p role="alert" className="chip tint-rose">{error}</p>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={onForm((f) => { void ask(f.prompt ?? ''); })}>
          <input name="prompt" maxLength={1000} placeholder="Ask anything, or leave empty for the daily brief" aria-label="Question for the AI" className="input" />
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Thinking…' : 'Ask'}</button>
        </form>
      </Section>
      <Section title="Model settings">
        <div className="grid gap-3">
          <label className="label">Model
            <select className="input" value={model.id} onChange={(e) => { setAI({ modelId: e.target.value }); }}>
              {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          {model.provider === 'local' ? (
            <p className="muted text-sm">Runs in your browser. Nothing leaves this device.</p>
          ) : (
            <>
              {model.provider !== 'ollama' && (
                <label className="label">API key (kept for this browser session only)
                  <input type="password" autoComplete="off" className="input" placeholder={KEY_HINTS[model.provider]} value={keys[model.provider] ?? ''}
                    onChange={(e) => { setKeys({ ...keys, [model.provider]: e.target.value }); }} />
                </label>
              )}
              {model.provider === 'ollama' && (
                <label className="label">Ollama URL<input className="input" placeholder="http://localhost:11434" value={state.ai.ollamaUrl} onChange={(e) => { setAI({ ollamaUrl: e.target.value }); }} /></label>
              )}
              <label className="label">Custom model ID (optional)<input className="input" placeholder={model.model} value={state.ai.customModel} onChange={(e) => { setAI({ customModel: e.target.value }); }} /></label>
              <p className="muted text-sm">Your agenda, tasks and exams are sent to {model.label} to write the answer.</p>
            </>
          )}
        </div>
      </Section>
    </div>
  );
}
