import { useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { parseIcs } from '../core/ics.ts';
import { UNIVERSITIES, findUniversity, normalizeFeedUrl, uniName } from '../core/mytimetable.ts';
import { applyImport } from '../core/planner.ts';
import { exportBackup, httpsUrl, importBackup } from '../core/state.ts';
import { fetchFeed } from '../core/sync.ts';
import type { Feed, FeedKind, Result } from '../core/types.ts';
import type { Lang, Messages } from '../core/i18n/index.ts';
import { Section, type ViewProps } from './ui.tsx';

const KINDS: readonly FeedKind[] = ['mytimetable', 'canvas', 'portaal', 'google', 'outlook'];

/** Validate a pasted link into a Feed; MyTimetable links must match the chosen university. */
function toFeed(kind: FeedKind, raw: string, university: string, lang: Lang, t: Messages): Result<Feed> {
  if (kind === 'mytimetable') {
    const r = normalizeFeedUrl(raw, university || undefined, lang);
    return r.ok ? { ok: true, value: { kind, url: r.value.url, university: r.value.university.id } } : r;
  }
  const url = httpsUrl(raw.trim().replace(/^webcals?:\/\//i, 'https://'));
  return url ? { ok: true, value: { kind, url } } : { ok: false, error: t.sync.needLink };
}

function FeedCard({ kind, state, update, t }: ViewProps & { kind: FeedKind }) {
  const saved = state.feeds.find((f) => f.kind === kind);
  const [url, setUrl] = useState(saved?.url ?? '');
  const [uni, setUni] = useState(saved?.kind === 'mytimetable' ? saved.university : '');
  const [status, setStatus] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' });
  const home = findUniversity(uni);

  const sync = async () => {
    const feed = toFeed(kind, url, uni, state.lang, t);
    if (!feed.ok) {
      setStatus({ busy: false, error: feed.error });
      return;
    }
    setStatus({ busy: true, error: '' });
    try {
      update(await fetchFeed(feed.value, state.lang));
      setUrl(feed.value.url);
      setStatus({ busy: false, error: '' });
      toast.success(t.sync.syncedToast(t.feeds[kind]));
    } catch (err) {
      setStatus({ busy: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
  const disconnect = () => {
    update((s) => ({ ...s, feeds: s.feeds.filter((f) => f.kind !== kind), events: s.events.filter((e) => e.source !== kind) }));
    setUrl('');
  };

  return (
    <Section title={t.feeds[kind]} tour={kind} action={saved?.lastSync && <span className="chip tint-mint">{t.sync.synced(saved.lastSync)}</span>}>
      <p className="muted mb-3 text-sm">{t.sync.help[kind]}</p>
      {kind === 'mytimetable' && (
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="label min-w-[12rem] flex-1">{t.sync.university}
            <select className="input" value={uni} onChange={(e) => { setUni(e.target.value); }}>
              <option value="">{t.sync.choose}</option>
              {UNIVERSITIES.map((u) => <option key={u.id} value={u.id}>{uniName(u, state.lang)}</option>)}
            </select>
          </label>
          {home && <a className="btn btn-quiet" href={`https://${home.host}`} target="_blank" rel="noreferrer">{t.sync.openMyTimetable}</a>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-[14rem] flex-1" type="url" inputMode="url" placeholder={t.sync.linkPlaceholder} aria-label={t.sync.linkLabel(t.feeds[kind])}
          value={url} onChange={(e) => { setUrl(e.target.value); }} />
        <button type="button" className="btn" disabled={status.busy || !url.trim()} onClick={() => { void sync(); }}>{status.busy ? t.sync.syncing : t.sync.sync}</button>
        {saved && <button type="button" className="btn btn-quiet" onClick={disconnect}>{t.sync.disconnect}</button>}
      </div>
      {status.error && <p role="alert" className="chip tint-rose mt-2">{status.error}</p>}
    </Section>
  );
}

const readFile = (e: ChangeEvent<HTMLInputElement>): Promise<string> | null => {
  const file = e.target.files?.[0];
  e.target.value = '';
  return file && file.size <= 5 * 1024 * 1024 ? file.text() : null;
};

export function SyncView({ state, update, t }: ViewProps) {
  const [uploadKind, setUploadKind] = useState<FeedKind>('portaal');

  const uploadIcs = async (e: ChangeEvent<HTMLInputElement>) => {
    try {
      const imported = parseIcs((await readFile(e)) ?? '', uploadKind, new Date(), state.lang);
      update((s) => applyImport(s, uploadKind, imported));
      toast.success(t.sync.imported(imported.events.length));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.sync.unreadable);
    }
  };
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const r = importBackup((await readFile(e)) ?? '', state.lang);
    if (r.ok) update(() => r.value);
    toast[r.ok ? 'success' : 'error'](r.ok ? t.sync.restored : r.error);
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportBackup(state)], { type: 'application/json' }));
    a.download = `studentplanner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {KINDS.map((k) => <FeedCard key={k} kind={k} state={state} update={update} t={t} />)}
      <Section title={t.sync.files} tour="files">
        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="label">{t.sync.importAs}
              <select className="input" value={uploadKind} onChange={(e) => { setUploadKind(KINDS.find((k) => k === e.target.value) ?? 'portaal'); }}>
                {KINDS.map((k) => <option key={k} value={k}>{t.feeds[k]}</option>)}
              </select>
            </label>
            <label className="btn btn-quiet">{t.sync.chooseIcs}<input type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => { void uploadIcs(e); }} /></label>
          </div>
          <p className="muted text-sm">{t.sync.snapshot}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={download}>{t.sync.download}</button>
            <label className="btn btn-quiet">{t.sync.restore}<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { void restore(e); }} /></label>
          </div>
          <p className="muted text-sm">{t.sync.backupNote}</p>
        </div>
      </Section>
    </div>
  );
}
