import React, { useState } from 'react';
import { toast } from 'sonner';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  CloudDownload,
  Download,
  ExternalLink,
  GraduationCap,
  HardDrive,
  RefreshCw,
  Upload,
  Video,
} from 'lucide-react';
import { AgendaEvent, Course, DashboardState, EventSource, SyncSettings } from '../types';
import {
  fetchAndParseCanvasIcs,
  fetchAndParseIcs,
  fetchAndParseMyTimetable,
  fetchGoogleCalendarEvents,
  fetchMicrosoftGraphEvents,
  parseCanvasIcsText,
  parseIcsText,
  parseMyTimetableIcsText,
  requestGoogleCalendarToken,
} from '../services/integrations';
import { MAX_UPLOAD_BYTES } from '../utils/security';
import { UNIVERSITIES, findUniversity } from '../modules/mytimetable/index.mjs';

interface SyncViewProps {
  state: DashboardState;
  onUpdateSyncSettings: (patch: Partial<SyncSettings>) => void;
  onImportEvents: (events: Omit<AgendaEvent, 'id'>[], replaceSource?: EventSource) => void;
  onImportCourses: (courses: Course[]) => void;
  onImportBackup: (rawJson: string) => void;
  onExportBackup: () => void;
}

export const SyncView: React.FC<SyncViewProps> = ({
  state,
  onUpdateSyncSettings,
  onImportEvents,
  onImportCourses,
  onImportBackup,
  onExportBackup,
}) => {
  const { syncSettings } = state;

  // Ephemeral OAuth access tokens (kept in memory only)
  const [googleToken, setGoogleToken] = useState<string>('');
  const [msToken, setMsToken] = useState<string>('');

  const [statusMsg, setStatusMsgState] = useState<{ tone: 'mint' | 'rose'; text: string } | null>(
    null
  );
  const setStatusMsg = (next: { tone: 'mint' | 'rose'; text: string } | null) => {
    setStatusMsgState(next);
    if (!next) return;
    if (next.tone === 'mint') toast.success(next.text);
    else toast.error(next.text);
  };
  const [busy, setBusy] = useState<string | null>(null);

  const stampNow = () =>
    new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  // 1. Google Calendar OAuth + Pull
  const handleGoogleConnectAndSync = async () => {
    if (!syncSettings.googleClientId.trim()) {
      setStatusMsg({
        tone: 'rose',
        text: 'Enter your Google OAuth Client ID first (or use a Google Secret ICS URL below).',
      });
      return;
    }
    setBusy('google');
    setStatusMsg(null);
    try {
      const token = googleToken || (await requestGoogleCalendarToken(syncSettings.googleClientId));
      setGoogleToken(token);
      const events = await fetchGoogleCalendarEvents(token, syncSettings.googleCalendarId);
      onImportEvents(events, 'google');
      onUpdateSyncSettings({ googleConnected: true, googleLastSync: stampNow() });
      setStatusMsg({
        tone: 'mint',
        text: `Synced ${events.length} upcoming event${events.length === 1 ? '' : 's'} from Google Calendar.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Google Calendar sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleGoogleIcsSync = async () => {
    if (!syncSettings.googleIcsUrl.trim()) return;
    setBusy('google-ics');
    setStatusMsg(null);
    try {
      const events = await fetchAndParseIcs(syncSettings.googleIcsUrl, 'google', 'personal');
      onImportEvents(events, 'google');
      onUpdateSyncSettings({ googleConnected: true, googleLastSync: stampNow() });
      setStatusMsg({
        tone: 'mint',
        text: `Imported ${events.length} event${events.length === 1 ? '' : 's'} from your Google ICS feed.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Google ICS sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  // 2. PortaalvoorTalent (Eduarte / talnet.myx.nl) ICS URL or .ics upload
  const handlePortaalSync = async () => {
    if (!syncSettings.portaalIcsUrl.trim()) {
      setStatusMsg({
        tone: 'rose',
        text: 'Paste your PortaalvoorTalent / Eduarte / talnet.myx.nl iCal (.ics) link first.',
      });
      return;
    }
    setBusy('portaal');
    setStatusMsg(null);
    try {
      const events = await fetchAndParseIcs(syncSettings.portaalIcsUrl, 'portaal', 'class');
      onImportEvents(events, 'portaal');
      onUpdateSyncSettings({ portaalLastSync: stampNow() });
      setStatusMsg({
        tone: 'mint',
        text: `Synced ${events.length} school lessons from PortaalvoorTalent.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'PortaalvoorTalent sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleIcsFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    source: EventSource,
    category: AgendaEvent['category']
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setStatusMsg({ tone: 'rose', text: 'Calendar file exceeds the 2 MB upload limit.' });
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      if (source === 'canvas') {
        const { events, courses } = parseCanvasIcsText(text);
        onImportCourses(courses);
        onImportEvents(events, 'canvas');
        onUpdateSyncSettings({ canvasLastSync: stampNow() });
        setStatusMsg({
          tone: 'mint',
          text: `Imported ${events.length} Canvas agenda items and ${courses.length} course${
            courses.length === 1 ? '' : 's'
          } into Courses from ${file.name}.`,
        });
      } else if (source === 'mytimetable') {
        const events = parseMyTimetableIcsText(text);
        onImportEvents(events, 'mytimetable');
        onUpdateSyncSettings({ mytimetableLastSync: stampNow() });
        setStatusMsg({
          tone: 'mint',
          text: `Imported ${events.length} timetable event${events.length === 1 ? '' : 's'} from ${file.name}. A downloaded file won't update by itself; use the Connect calendar link for live updates.`,
        });
      } else {
        const events = parseIcsText(text, source, category);
        onImportEvents(events, source);
        if (source === 'portaal') onUpdateSyncSettings({ portaalLastSync: stampNow() });
        if (source === 'outlook') onUpdateSyncSettings({ microsoftLastSync: stampNow() });
        setStatusMsg({
          tone: 'mint',
          text: `Imported ${events.length} events from ${file.name}.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Could not read .ics file.',
      });
    }
    e.target.value = '';
  };

  // 3. Microsoft Outlook & Teams (Graph API token OR Outlook ICS)
  const handleMicrosoftGraphSync = async () => {
    if (!msToken.trim()) {
      setStatusMsg({
        tone: 'rose',
        text: 'Paste a Microsoft Graph access token (from Graph Explorer or Azure App) or use your Outlook ICS link below.',
      });
      return;
    }
    setBusy('microsoft');
    setStatusMsg(null);
    try {
      const events = await fetchMicrosoftGraphEvents(msToken);
      onImportEvents(events, 'outlook');
      onUpdateSyncSettings({ microsoftConnected: true, microsoftLastSync: stampNow() });
      const teamsCount = events.filter((e) => e.source === 'teams').length;
      setStatusMsg({
        tone: 'mint',
        text: `Synced ${events.length} Outlook events (${teamsCount} Microsoft Teams meeting${
          teamsCount === 1 ? '' : 's'
        } with direct Join links).`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Microsoft Graph sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleOutlookIcsSync = async () => {
    if (!syncSettings.outlookIcsUrl.trim()) return;
    setBusy('outlook-ics');
    setStatusMsg(null);
    try {
      const events = await fetchAndParseIcs(syncSettings.outlookIcsUrl, 'outlook', 'class');
      onImportEvents(events, 'outlook');
      onUpdateSyncSettings({ microsoftConnected: true, microsoftLastSync: stampNow() });
      setStatusMsg({
        tone: 'mint',
        text: `Synced ${events.length} Outlook & Teams events from your ICS feed.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Outlook ICS sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  // MyTimetable (Dutch universities): personal "Connect calendar" link, refreshed on every visit
  const selectedUni = findUniversity(syncSettings.mytimetableUniversity);
  const handleMyTimetableSync = async () => {
    if (!syncSettings.mytimetableIcsUrl.trim()) {
      setStatusMsg({
        tone: 'rose',
        text: 'Paste your personal MyTimetable calendar link first (MyTimetable → Connect calendar).',
      });
      return;
    }
    setBusy('mytimetable');
    setStatusMsg(null);
    try {
      const { events, feedUrl, universityId, universityName, skippedOutsideWindow } = await fetchAndParseMyTimetable(
        syncSettings.mytimetableIcsUrl,
        syncSettings.mytimetableUniversity
      );
      onImportEvents(events, 'mytimetable');
      // Picks the university automatically when the student pasted a link without choosing one.
      // Store the cleaned https:// link: webcal:// and alias hosts would not survive a reload.
      onUpdateSyncSettings({
        mytimetableLastSync: stampNow(),
        mytimetableUniversity: universityId,
        mytimetableIcsUrl: feedUrl,
      });
      setStatusMsg({
        tone: 'mint',
        text:
          events.length === 0
            ? `Connected to ${universityName}, but the next 10 weeks are empty. Check which timetables you selected in MyTimetable.`
            : `Synced ${events.length} lesson${events.length === 1 ? '' : 's'} from ${universityName} MyTimetable (next 10 weeks${
                skippedOutsideWindow ? `; ${skippedOutsideWindow} outside that window skipped` : ''
              }).`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'MyTimetable sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  // 4. Canvas LMS (Agenda + Auto-Extracted Courses)
  const handleCanvasSync = async () => {
    if (!syncSettings.canvasIcsUrl.trim()) {
      setStatusMsg({
        tone: 'rose',
        text: 'Paste your Canvas Calendar Feed (.ics) link first.',
      });
      return;
    }
    setBusy('canvas');
    setStatusMsg(null);
    try {
      const { events, courses } = await fetchAndParseCanvasIcs(syncSettings.canvasIcsUrl);
      onImportCourses(courses);
      onImportEvents(events, 'canvas');
      onUpdateSyncSettings({ canvasLastSync: stampNow() });
      setStatusMsg({
        tone: 'mint',
        text: `Synced ${events.length} Canvas agenda items and added ${courses.length} course${
          courses.length === 1 ? '' : 's'
        } to your Courses tab.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Canvas sync failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {statusMsg && (
        <div
          className="rounded-[14px] px-4 py-3 text-[13px] font-semibold border flex items-center gap-2"
          style={{
            backgroundColor: `var(--tint-${statusMsg.tone}-bg)`,
            borderColor: `var(--tint-${statusMsg.tone}-border)`,
            color: `var(--tint-${statusMsg.tone}-ink)`,
          }}
        >
          <CheckCircle2 size={16} strokeWidth={2} className="shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* CARD 0: MYTIMETABLE (DUTCH UNIVERSITIES) */}
        <section className="surface-card p-5 flex flex-col gap-3.5" aria-labelledby="mytimetable-title">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--tint-amber-bg)', color: 'var(--tint-amber-ink)' }}
              >
                <GraduationCap size={17} strokeWidth={2} />
              </div>
              <div>
                <h2 id="mytimetable-title" className="text-[16px] font-bold">
                  MyTimetable (Dutch universities)
                </h2>
                <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  Your live university timetable: UvA, VU, Utrecht, Leiden, TU Delft, Erasmus, Radboud and more
                </p>
              </div>
            </div>
            {syncSettings.mytimetableLastSync && (
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0"
                style={{ backgroundColor: 'var(--tint-amber-bg)', color: 'var(--tint-amber-ink)' }}
              >
                Synced {syncSettings.mytimetableLastSync}
              </span>
            )}
          </div>

          <label htmlFor="mytimetable-uni" className="-mb-2 text-[12px] font-bold" style={{ color: 'var(--ink-secondary)' }}>
            University
          </label>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              id="mytimetable-uni"
              value={syncSettings.mytimetableUniversity}
              onChange={(e) => onUpdateSyncSettings({ mytimetableUniversity: e.target.value })}
              className="flex-1 min-w-[12rem] text-[12.5px] px-3 py-2 rounded-[10px] border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)', color: 'var(--ink-primary)' }}
            >
              <option value="">Choose your university…</option>
              {[...UNIVERSITIES]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            {selectedUni && (
              <a
                href={`https://${selectedUni.host}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="pressable inline-flex items-center justify-center gap-1.5 text-[12px] font-bold px-3 py-2 rounded-full border shrink-0"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
              >
                Open MyTimetable
                <ExternalLink size={12} strokeWidth={2.25} />
              </a>
            )}
          </div>

          <ol className="text-[12px] leading-relaxed list-decimal pl-5 flex flex-col gap-0.5" style={{ color: 'var(--ink-secondary)' }}>
            <li>Open {selectedUni ? <strong>{selectedUni.name}</strong> : 'your university'}'s MyTimetable and log in.</li>
            <li>
              Click <strong>Connect calendar</strong> (<em>Agenda koppelen</em>). Not <em>Download</em>: a downloaded file never updates.
            </li>
            <li>Copy the link it shows and paste it below. Changes to your timetable then appear here automatically.</li>
          </ol>

          <div className="flex gap-2">
            <input
              type="url"
              inputMode="url"
              maxLength={2048}
              value={syncSettings.mytimetableIcsUrl}
              onChange={(e) =>
                onUpdateSyncSettings({ mytimetableIcsUrl: e.target.value.replace(/^\s*webcals?:\/\//i, 'https://') })
              }
              placeholder={`https://${selectedUni?.host ?? 'mytimetable.uu.nl'}/ical?…`}
              aria-label="MyTimetable calendar link"
              className="flex-1 min-w-0 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <button
              type="button"
              disabled={busy === 'mytimetable'}
              onClick={handleMyTimetableSync}
              className="pressable inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-bold cursor-pointer disabled:opacity-50 shrink-0"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              <RefreshCw size={14} strokeWidth={2} className={busy === 'mytimetable' ? 'animate-spin' : ''} />
              Sync
            </button>
          </div>

          <label
            className="pressable inline-flex items-center gap-1.5 self-start text-[12px] font-bold px-3 py-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
          >
            <Upload size={13} />
            Or upload a downloaded .ics file
            <input
              type="file"
              accept=".ics,text/calendar"
              className="hidden"
              onChange={(e) => handleIcsFileUpload(e, 'mytimetable', 'class')}
            />
          </label>

          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            The link contains a personal code, so anyone who has it can see your timetable. It is stored only in this browser.
            If it leaks, reset it in MyTimetable under <em>Settings → Applications</em>.
          </p>
        </section>

        {/* CARD 1: GOOGLE CALENDAR API */}
        <section className="surface-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--tint-sky-bg)',
                  color: 'var(--tint-sky-ink)',
                }}
              >
                <Calendar size={17} strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-[16px] font-bold">Google Calendar API</h2>
                <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  Pull your upcoming Google Calendar events directly into your unified Agenda
                </p>
              </div>
            </div>
            {syncSettings.googleLastSync && (
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0"
                style={{
                  backgroundColor: 'var(--tint-sky-bg)',
                  color: 'var(--tint-sky-ink)',
                }}
              >
                Synced {syncSettings.googleLastSync}
              </span>
            )}
          </div>

          <div>
            <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
              Google Cloud OAuth Client ID (Web Application, origin: {window.location.origin})
            </label>
            <input
              type="text"
              maxLength={200}
              value={syncSettings.googleClientId}
              onChange={(e) => onUpdateSyncSettings({ googleClientId: e.target.value })}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
              className="w-full text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy === 'google'}
              onClick={handleGoogleConnectAndSync}
              className="pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-bold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <RefreshCw size={13} className={busy === 'google' ? 'animate-spin' : ''} />
              {googleToken ? 'Sync Google Calendar' : 'Connect & Sync Google'}
            </button>
            <span className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
              Calendar ID: <code>{syncSettings.googleCalendarId || 'primary'}</code>
            </span>
          </div>

          <div className="pt-2 border-t flex flex-col gap-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <label className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
              Or quick read-only sync via Google Secret iCal (.ics) address
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                maxLength={500}
                value={syncSettings.googleIcsUrl}
                onChange={(e) => onUpdateSyncSettings({ googleIcsUrl: e.target.value })}
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                className="flex-1 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <button
                type="button"
                disabled={!syncSettings.googleIcsUrl.trim() || busy === 'google-ics'}
                onClick={handleGoogleIcsSync}
                className="pressable px-3.5 py-2 rounded-full text-[12px] font-bold border cursor-pointer disabled:opacity-45"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Pull ICS
              </button>
            </div>
          </div>
        </section>

        {/* CARD 2: PORTAALVOORTALENT (EDUARTE / TALNET ROOSTER) */}
        <section className="surface-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--tint-amber-bg)',
                  color: 'var(--tint-amber-ink)',
                }}
              >
                <GraduationCap size={17} strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-[16px] font-bold">PortaalvoorTalent (Rooster)</h2>
                <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  ROCvA / Eduarte / talnet.myx.nl school schedule via live iCal (.ics) feed
                </p>
              </div>
            </div>
            {syncSettings.portaalLastSync && (
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0"
                style={{
                  backgroundColor: 'var(--tint-amber-bg)',
                  color: 'var(--tint-amber-ink)',
                }}
              >
                Synced {syncSettings.portaalLastSync}
              </span>
            )}
          </div>

          <p className="text-[12px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            In <strong>PortaalvoorTalent</strong> (or <strong>Eduarte / talnet.myx.nl</strong>), open your <em>Agenda / Rooster</em> → click <strong>Koppelen / Exporteren (iCal .ics)</strong> and paste the link below. Proxied locally with zero CORS issues.
          </p>

          <div className="flex gap-2">
            <input
              type="url"
              maxLength={500}
              value={syncSettings.portaalIcsUrl}
              onChange={(e) => onUpdateSyncSettings({ portaalIcsUrl: e.target.value })}
              placeholder="https://talnet.myx.nl/... or Eduarte .ics URL"
              className="flex-1 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <button
              type="button"
              disabled={busy === 'portaal'}
              onClick={handlePortaalSync}
              className="pressable inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-bold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <CloudDownload size={14} strokeWidth={2} />
              Sync
            </button>
          </div>

          <label
            className="pressable inline-flex items-center gap-1.5 self-start text-[12px] font-bold px-3 py-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
          >
            <Upload size={13} />
            Or upload exported .ics file
            <input
              type="file"
              accept=".ics,text/calendar"
              className="hidden"
              onChange={(e) => handleIcsFileUpload(e, 'portaal', 'class')}
            />
          </label>
        </section>

        {/* CARD 3: CANVAS LMS (AGENDA & COURSES) */}
        <section className="surface-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--tint-rose-bg)',
                  color: 'var(--tint-rose-ink)',
                }}
              >
                <BookOpen size={17} strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-[16px] font-bold">Canvas LMS (Agenda &amp; Courses)</h2>
                <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  Imports your Canvas deadlines &amp; lessons into Agenda AND adds your Canvas courses to Courses
                </p>
              </div>
            </div>
            {syncSettings.canvasLastSync && (
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0"
                style={{
                  backgroundColor: 'var(--tint-rose-bg)',
                  color: 'var(--tint-rose-ink)',
                }}
              >
                Synced {syncSettings.canvasLastSync}
              </span>
            )}
          </div>

          <p className="text-[12px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            In <strong>Canvas</strong>, open <em>Calendar (Kalender)</em> → click <strong>Calendar Feed (Kalenderfeed)</strong> at the bottom of the right sidebar and paste the <code>.ics</code> link below.
          </p>

          <div className="flex gap-2">
            <input
              type="url"
              maxLength={500}
              value={syncSettings.canvasIcsUrl}
              onChange={(e) => onUpdateSyncSettings({ canvasIcsUrl: e.target.value })}
              placeholder="https://school.instructure.com/feeds/calendars/user_xxx.ics"
              className="flex-1 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <button
              type="button"
              disabled={busy === 'canvas'}
              onClick={handleCanvasSync}
              className="pressable inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-bold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <CloudDownload size={14} strokeWidth={2} />
              Sync Canvas
            </button>
          </div>

          <label
            className="pressable inline-flex items-center gap-1.5 self-start text-[12px] font-bold px-3 py-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
          >
            <Upload size={13} />
            Or upload Canvas .ics file
            <input
              type="file"
              accept=".ics,text/calendar"
              className="hidden"
              onChange={(e) => handleIcsFileUpload(e, 'canvas', 'deadline')}
            />
          </label>
        </section>

        {/* CARD 4: MICROSOFT OUTLOOK & TEAMS */}
        <section className="surface-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--tint-lavender-bg)',
                  color: 'var(--tint-lavender-ink)',
                }}
              >
                <Video size={17} strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-[16px] font-bold">Microsoft Outlook &amp; Teams</h2>
                <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  Pull Outlook agenda &amp; Teams online classes (with 1-click Join links)
                </p>
              </div>
            </div>
            {syncSettings.microsoftLastSync && (
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0"
                style={{
                  backgroundColor: 'var(--tint-lavender-bg)',
                  color: 'var(--tint-lavender-ink)',
                }}
              >
                Synced {syncSettings.microsoftLastSync}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
                Option A · Outlook Published ICS link (Outlook Web → Settings → Calendar → Shared calendars → Publish)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  maxLength={500}
                  value={syncSettings.outlookIcsUrl}
                  onChange={(e) => onUpdateSyncSettings({ outlookIcsUrl: e.target.value })}
                  placeholder="https://outlook.office365.com/owa/calendar/.../reachcalendar.ics"
                  className="flex-1 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="button"
                  disabled={!syncSettings.outlookIcsUrl.trim() || busy === 'outlook-ics'}
                  onClick={handleOutlookIcsSync}
                  className="pressable px-3.5 py-2 rounded-full text-[12.5px] font-bold cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  Sync ICS
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
                Option B · Microsoft Graph Access Token (<code>Calendars.Read</code> — pulls Teams Join URLs directly)
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  maxLength={4096}
                  value={msToken}
                  onChange={(e) => setMsToken(e.target.value)}
                  placeholder="Paste Graph Explorer or MSAL Bearer token..."
                  className="flex-1 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="button"
                  disabled={busy === 'microsoft'}
                  onClick={handleMicrosoftGraphSync}
                  className="pressable px-3.5 py-2 rounded-full text-[12px] font-bold border cursor-pointer disabled:opacity-50"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  Sync Graph
                </button>
              </div>
            </div>
          </div>

          <label
            className="pressable inline-flex items-center gap-1.5 self-start text-[12px] font-bold px-3 py-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
          >
            <Upload size={13} />
            Or upload Outlook .ics export
            <input
              type="file"
              accept=".ics,text/calendar"
              className="hidden"
              onChange={(e) => handleIcsFileUpload(e, 'outlook', 'class')}
            />
          </label>
        </section>

        {/* CARD 4: PORTABLE MULTI-PC TRANSFER & BACKUP */}
        <section className="surface-card p-5 lg:col-span-2 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--tint-mint-bg)',
                  color: 'var(--tint-mint-ink)',
                }}
              >
                <HardDrive size={17} strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-[16px] font-bold">Multi-PC Portable Transfer &amp; Backup</h2>
                <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  Move your entire agenda, courses, exams, notes &amp; look between PCs in one click (API keys are automatically stripped)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onExportBackup();
                setStatusMsgState({
                  tone: 'mint',
                  text: 'Exported portable backup (.json) with API keys stripped for safety.',
                });
              }}
              className="pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <Download size={14} strokeWidth={2} />
              Export Backup (.json)
            </button>

            <label
              className="pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-bold border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
            >
              <Upload size={14} strokeWidth={2} />
              Import Backup (.json)
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > MAX_UPLOAD_BYTES) {
                    setStatusMsg({ tone: 'rose', text: 'Backup file exceeds the 2 MB upload limit.' });
                    e.target.value = '';
                    return;
                  }
                  try {
                    const text = await file.text();
                    onImportBackup(text);
                    setStatusMsg({
                      tone: 'mint',
                      text: `Restored your dashboard from ${file.name}.`,
                    });
                  } catch (err) {
                    setStatusMsg({
                      tone: 'rose',
                      text: err instanceof Error ? err.message : 'Invalid backup file.',
                    });
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <p className="text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
            <strong>Plug into any PC:</strong> Copy the compact <code>StudentPlanner</code> folder onto a USB drive or OneDrive and double-click <code>Start-StudentPlanner.bat</code>. It launches locally on <code>http://127.0.0.1:4173</code> (no <code>node_modules</code> needed) and can be installed as a standalone desktop app via your browser&rsquo;s <strong>Install App</strong> icon.
          </p>
        </section>
      </div>
    </div>
  );
};
