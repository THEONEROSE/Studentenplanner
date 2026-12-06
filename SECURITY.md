# Security Policy & Incident Response — StudentPlanner

## Architecture & Privacy Model
- **Local-first:** schedules, tasks, courses, exams and notes live in each user's own browser (`localStorage`). No central database stores user data.
- **Session-only AI keys:** AI provider keys live in `sessionStorage` under their own key. They are not part of `State`, so they never reach `localStorage` or a `.json` backup.
- **Calendar proxy (`functions/api/ics-proxy.ts`, Cloudflare Pages Function):** GET only, refuses cross-site requests (`Sec-Fetch-Site`), HTTPS on port 443 only, host allowlist (`src/core/allowlist.ts`: `*.myx.nl`, `*.eduarte.nl`, `outlook.office365.com`, `calendar.google.com`, `*.instructure.com`, MyTimetable hosts, plus `ALLOWED_CALENDAR_HOSTS` env), redirects refused (`redirect: 'manual'`, any 3xx is a 502), 10 s timeout, 5 MB streaming cap, body must contain `BEGIN:VCALENDAR`. Vite dev and preview run this same handler.
- **What the proxy no longer does (since the 2026-12 simplification):** no DNS pinning against private IPs and no per-IP rate limit. Both lived in the removed Node server. On Cloudflare the fetch runs from the edge, where private ranges are unreachable, and the allowlist limits targets to public calendar hosts. Use Cloudflare's rate-limiting rules if abuse shows up.
- **AI prompt safety:** fixed system prompt with `<untrusted_calendar_and_student_data>` delimiters (closing tags in user data are redacted), 1,000-char prompt cap, 600 max output tokens.

## Pre-Push & Pre-Deploy Commands
```bash
npm run check   # eslint (strict type-checked, no inline disables) + tests + typecheck + build
```
Turn on GitHub Secret Scanning with Push Protection (below); it replaces the old local secret-scan script.

## Account & Infrastructure Checklist (Manual)
- [ ] Enable **2FA (Authenticator app / Passkey)** on GitHub, Cloudflare, and your domain registrar.
- [ ] Enable **GitHub Secret Scanning** and **Push Protection** in Repository Settings → Code security.
- [ ] Use **separate API keys** for development (`localhost`) and production (`*.pages.dev`).
- [ ] Set **billing alerts at 50%, 80%, and 100%** on Google Cloud, OpenAI, Anthropic, and OpenRouter.
- [ ] Remove any ex-collaborators from GitHub and Cloudflare dashboards.
- [ ] Keep any preview/staging branches behind **Cloudflare Access** if testing private features.

## Incident Response & Key Rotation Runbook
If a key or credential is ever accidentally exposed:
1. **Revoke & rotate immediately** (do not wait):
   - **Google Gemini:** [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials)
   - **OpenAI:** [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
   - **Anthropic:** [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys)
   - **OpenRouter:** [openrouter.ai/keys](https://openrouter.ai/keys)
   - **GitHub / Cloudflare:** Revoke active tokens & sessions in account security settings.
2. **Purge from Git history** if committed (`git filter-repo` or BFG Repo-Cleaner) and force-push.
3. **Audit usage logs** on the affected provider dashboard for unexpected spend or traffic spikes.
