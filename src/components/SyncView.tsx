import { useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { parseIcs } from '../core/ics.ts';
import { UNIVERSITIES, findUniversity, normalizeFeedUrl } from '../core/mytimetable.ts';
import { applyImport } from '../core/planner.ts';
import { exportBackup, httpsUrl, importBackup } from '../core/state.ts';
import { FEED_LABELS, fetchFeed } from '../core/sync.ts';
import type { Feed, FeedKind, Result } from '../core/types.ts';
import { Section, type ViewProps } from './ui.tsx';

const HELP: Record<FeedKind, string> = {
  mytimetable: 'In MyTimetable, log in, click "Connect calendar" (Agenda koppelen) and copy the link. It contains a personal code: anyone with it can read your timetable, so reset it in MyTimetable under Settings → Applications if it leaks.',
  canvas: 'Canvas → Calendar → Calendar feed → copy the link. Courses and deadlines are imported; deadlines also become tasks.',
  portaal: 'PortaalvoorTalent/MyX, Eduarte, Magister, Zermelo or Xedule: copy the iCal (.ics) export link of your rooster.',
  google: 'Google Calendar → Settings → your calendar → "Secret address in iCal format".',
  outlook: 'Outlook on the web → Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link.',
};
const KINDS: readonly FeedKind[] = ['mytimetable', 'canvas', 'portaal', 'google', 'outlook'];

/** Validate a pasted link into a Feed; MyTimetable links must match the chosen university. */
function toFeed(kind: FeedKind, raw: string, university: string): Result<Feed> {
  if (kind === 'mytimetable') {
    const r = normalizeFeedUrl(raw, university || undefined);
    return r.ok ? { ok: true, value: { kind, url: r.value.url, university: r.value.university.id } } : r;
  }
  const url = httpsUrl(raw.trim().replace(/^webcals?:\/\//i, 'https://'));
  return url ? { ok: true, value: { kind, url } } : { ok: false, error: 'Paste the full https:// or webcal:// calendar link.' };
}

function FeedCard({ kind, state, update }: ViewProps & { kind: FeedKind }) {
  const saved = state.feeds.find((f) => f.kind === kind);
  const [url, setUrl] = useState(saved?.url ?? '');
  const [uni, setUni] = useState(saved?.kind === 'mytimetable' ? saved.university : '');
  const [status, setStatus] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' });
  const home = findUniversity(uni);

  const sync = async () => {
    const feed = toFeed(kind, url, uni);
    if (!feed.ok) {
      setStatus({ busy: false, error: feed.error });
      return;
    }
    setStatus({ busy: true, error: '' });
    try {
      update(await fetchFeed(feed.value));
      setUrl(feed.value.url);
      setStatus({ busy: false, error: '' });
      toast.success(`${FEED_LABELS[kind]} synced`);
    } catch (err) {
      setStatus({ busy: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
  const disconnect = () => {
    update((s) => ({ ...s, feeds: s.feeds.filter((f) => f.kind !== kind), events: s.events.filter((e) => e.source !== kind) }));
    setUrl('');
  };

  return (
    <Section title={FEED_LABELS[kind]} action={saved?.lastSync && <span className="chip tint-mint">Synced {saved.lastSync}</span>}>
      <p className="muted mb-3 text-sm">{HELP[kind]}</p>
      {kind === 'mytimetable' && (
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="label min-w-[12rem] flex-1">University
            <select className="input" value={uni} onChange={(e) => { setUni(e.target.value); }}>
              <option value="">Choose…</option>
              {UNIVERSITIES.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          {home && <a className="btn btn-quiet" href={`https://${home.host}`} target="_blank" rel="noreferrer">Open MyTimetable</a>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-[14rem] flex-1" type="url" inputMode="url" placeholder="https:// or webcal:// link" aria-label={`${FEED_LABELS[kind]} calendar link`}
          value={url} onChange={(e) => { setUrl(e.target.value); }} />
        <button type="button" className="btn" disabled={status.busy || !url.trim()} onClick={() => { void sync(); }}>{status.busy ? 'Syncing…' : 'Sync'}</button>
        {saved && <button type="button" className="btn btn-quiet" onClick={disconnect}>Disconnect</button>}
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

export function SyncView({ state, update }: ViewProps) {
  const [uploadKind, setUploadKind] = useState<FeedKind>('portaal');

  const uploadIcs = async (e: ChangeEvent<HTMLInputElement>) => {
    try {
      const imported = parseIcs((await readFile(e)) ?? '', uploadKind);
      update((s) => applyImport(s, uploadKind, imported));
      toast.success(`Imported ${String(imported.events.length)} events`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not read that file.');
    }
  };
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const r = importBackup((await readFile(e)) ?? '');
    if (r.ok) update(() => r.value);
    toast[r.ok ? 'success' : 'error'](r.ok ? 'Backup restored' : r.error);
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
      {KINDS.map((k) => <FeedCard key={k} kind={k} state={state} update={update} />)}
      <Section title="Files">
        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="label">Import an .ics file as
              <select className="input" value={uploadKind} onChange={(e) => { setUploadKind(KINDS.find((k) => k === e.target.value) ?? 'portaal'); }}>
                {KINDS.map((k) => <option key={k} value={k}>{FEED_LABELS[k]}</option>)}
              </select>
            </label>
            <label className="btn btn-quiet">Choose .ics<input type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => { void uploadIcs(e); }} /></label>
          </div>
          <p className="muted text-sm">Downloaded .ics files are a one-time snapshot; a pasted link keeps itself up to date.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={download}>Download backup</button>
            <label className="btn btn-quiet">Restore backup<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { void restore(e); }} /></label>
          </div>
          <p className="muted text-sm">Backups never contain API keys. Use them to move to another computer.</p>
        </div>
      </Section>
    </div>
  );
}
