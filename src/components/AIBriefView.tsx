import React, { useState } from 'react';
import {
  Bot,
  KeyRound,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AISettings, DashboardState } from '../types';
import {
  AI_MODEL_OPTIONS,
  PROVIDER_KEY_HELP,
  askDashboardAI,
  getSelectedModelOption,
} from '../services/ai';

interface AIBriefViewProps {
  state: DashboardState;
  onUpdateAISettings: (patch: Partial<AISettings>) => void;
  onAppendMessages: (userText: string, assistantText: string, modelLabel: string) => void;
  onClearChat: () => void;
}

const QUICK_PROMPTS = [
  'Give me my morning briefing',
  'Plan my free windows today',
  'Build an exam revision plan',
  'Quiz me on my next exam',
];

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={i} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const AIBriefView: React.FC<AIBriefViewProps> = ({
  state,
  onUpdateAISettings,
  onAppendMessages,
  onClearChat,
}) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const selectedModel = getSelectedModelOption(state.aiSettings.selectedModelOptionId);
  const needsKey =
    selectedModel.provider !== 'local' &&
    selectedModel.provider !== 'ollama' &&
    !state.aiSettings.apiKeys[selectedModel.provider]?.trim();

  const handleSend = async (textToSend?: string) => {
    const clean = (textToSend ?? prompt).trim();
    if (!clean || loading) return;
    setError(null);
    setLoading(true);
    if (!textToSend) setPrompt('');
    try {
      const reply = await askDashboardAI(clean, state);
      onAppendMessages(clean, reply.text, reply.modelLabel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      if (needsKey) setShowSettings(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Chat / Briefing Column */}
      <div className="lg:col-span-8 surface-card p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--tint-lavender-bg)',
                color: 'var(--tint-lavender-ink)',
              }}
            >
              <Sparkles size={16} strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-[16.5px] font-bold tracking-[-0.015em]">
                AI Agenda & Study Brief
              </h2>
              <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                Reads your live classes, clashes, free windows, exams & tasks. Switch models anytime.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              <KeyRound size={13} strokeWidth={2} />
              Keys & Endpoint
            </button>
            {state.aiMessages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                aria-label="Clear conversation"
                className="pressable p-1.5 rounded-full border cursor-pointer"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-muted)',
                }}
              >
                <Trash2 size={14} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>

        {/* Collapsible API Keys & Endpoint Drawer */}
        {showSettings && (
          <div
            className="rounded-[14px] p-4 border flex flex-col gap-3"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] font-bold">Provider Keys (kept in session memory only — auto-cleared when tab closes)</p>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="text-[12px] font-semibold cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                Hide
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                Object.keys(PROVIDER_KEY_HELP) as Array<keyof typeof PROVIDER_KEY_HELP>
              ).map((providerId) => (
                <div key={providerId}>
                  <label
                    className="text-[11px] font-semibold block mb-1"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {PROVIDER_KEY_HELP[providerId].label}
                  </label>
                  <input
                    type="password"
                    maxLength={256}
                    value={state.aiSettings.apiKeys[providerId] ?? ''}
                    onChange={(e) =>
                      onUpdateAISettings({
                        apiKeys: {
                          ...state.aiSettings.apiKeys,
                          [providerId]: e.target.value,
                        },
                      })
                    }
                    placeholder={PROVIDER_KEY_HELP[providerId].placeholder}
                    className="w-full text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  className="text-[11px] font-semibold block mb-1"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Local Ollama URL
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={state.aiSettings.ollamaUrl}
                  onChange={(e) => onUpdateAISettings({ ollamaUrl: e.target.value })}
                  placeholder="http://localhost:11434"
                  className="w-full text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </div>
              <div>
                <label
                  className="text-[11px] font-semibold block mb-1"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Custom Model Override (optional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={state.aiSettings.customModelId}
                  onChange={(e) => onUpdateAISettings({ customModelId: e.target.value })}
                  placeholder="e.g., deepseek/deepseek-r1 or mistral"
                  className="w-full text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => handleSend(q)}
              className="pressable text-[12.5px] font-semibold px-3 py-1.5 rounded-full border cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              {q}
            </button>
          ))}
        </div>

        {/* Message Feed */}
        <div className="flex flex-col gap-3 min-h-[260px] max-h-[460px] overflow-y-auto pr-1">
          {state.aiMessages.length === 0 ? (
            <div
              className="rounded-[14px] p-6 text-center border border-dashed my-auto"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
            >
              <Bot size={22} strokeWidth={1.75} className="mx-auto mb-2 opacity-70" />
              <p className="text-[14px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Pick any model from the switcher and ask about your day
              </p>
              <p className="text-[12.5px] mt-1">
                <strong>Smart Local Brief</strong> works offline with zero setup, or switch to Gemini, Claude, GPT, OpenRouter, or Ollama anytime.
              </p>
            </div>
          ) : (
            state.aiMessages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-[14px] p-3.5 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user' ? 'self-end max-w-[85%]' : 'self-start w-full'
                }`}
                style={{
                  backgroundColor:
                    msg.role === 'user' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                  color:
                    msg.role === 'user' ? 'var(--accent-primary-ink)' : 'var(--ink-primary)',
                }}
              >
                {msg.role === 'assistant' && msg.modelLabel && (
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--tint-lavender-bg)',
                        color: 'var(--tint-lavender-ink)',
                      }}
                    >
                      {msg.modelLabel}
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {msg.timestamp}
                    </span>
                  </div>
                )}
                {renderFormattedText(msg.content)}
              </div>
            ))
          )}
          {loading && (
            <div
              className="rounded-[14px] p-3.5 text-[13px] font-medium"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-muted)' }}
            >
              Thinking with {selectedModel.label}…
            </div>
          )}
        </div>

        {error && (
          <div
            className="rounded-[12px] px-3.5 py-2.5 text-[12.5px] font-medium border"
            style={{
              backgroundColor: 'var(--tint-rose-bg)',
              borderColor: 'var(--tint-rose-border)',
              color: 'var(--tint-rose-ink)',
            }}
          >
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2 pt-2 border-t"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <input
            type="text"
            maxLength={1000}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Ask ${selectedModel.label} about your schedule, exams, or study plan...`}
            className="flex-1 text-[13.5px] px-3.5 py-2.5 rounded-[12px] border bg-transparent"
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="pressable inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-[13px] font-bold cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            <Send size={14} strokeWidth={2.25} />
            Send
          </button>
        </form>
      </div>

      {/* Right Column: Model Switcher Panel */}
      <div className="lg:col-span-4 surface-card p-5 flex flex-col gap-3">
        <div>
          <h3 className="text-[15px] font-bold">Switch AI Model</h3>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            Change models before any prompt — every reply tags which model answered.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          {AI_MODEL_OPTIONS.map((model) => {
            const active = state.aiSettings.selectedModelOptionId === model.id;
            const hasKey =
              model.provider === 'local' ||
              model.provider === 'ollama' ||
              Boolean(state.aiSettings.apiKeys[model.provider]?.trim());
            return (
              <button
                key={model.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdateAISettings({
                    selectedModelOptionId: model.id,
                    customModelId: '',
                  })
                }
                className="pressable flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] border text-left cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--tint-lavender-bg)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--tint-lavender-border)' : 'transparent',
                }}
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-bold truncate">{model.label}</p>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {model.providerName}
                    {!hasKey ? ' · needs key' : ''}
                  </p>
                </div>
                <span
                  className="shrink-0 text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: active
                      ? 'var(--tint-lavender-badge-bg)'
                      : 'var(--bg-card)',
                    color: active ? 'var(--tint-lavender-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {model.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
