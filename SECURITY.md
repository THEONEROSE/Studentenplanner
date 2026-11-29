# Security Policy & Incident Response — StudentPlanner

## Architecture & Privacy Model
- **Local-first:** All student schedules, tasks, courses, exams, and notes live in each user's own browser (`localStorage`). No central database stores user PII.
- **Session-only AI keys:** AI provider API keys are kept strictly in `sessionStorage` (cleared when the browser tab closes) and are stripped from `localStorage` and `.json` backup exports.
- **Hardened Calendar Proxy (`/api/ics-proxy`):** Enforces an education/calendar domain allowlist (`*.myx.nl`, `*.eduarte.nl`, `outlook.office365.com`, `calendar.google.com`, `*.instructure.com`, etc.), HTTPS port 443 only, pinned-IP SSRF blocking, 5 MB streaming cap, same-origin checks, and 20 req/min rate limiting.
- **AI Prompt Safety:** Hardcoded system prompt with `<untrusted_calendar_and_student_data>` delimiters, 1,000-char prompt cap, 600 max output tokens, and 30 requests/hour session cap.

## Pre-Push & Pre-Deploy Commands
```bash
npm run secret-scan   # Scans repo for sk-, AIza, key=, .env, private keys
npm test              # Runs security regression tests (SSRF, allowlist, traversal, rate limit)
npm run pack          # Builds production bundle and packs compact StudentPlanner/ folder
```

## Account & Infrastructure Checklist (Manual)
- [ ] Enable **2FA (Authenticator app / Passkey)** on GitHub, Cloudflare, and your domain registrar.
- [ ] Enable **GitHub Secret Scanning** and **Push Protection** in Repository Settings → Code security.
- [ ] Use **separate API keys / OAuth Client IDs** for development (`localhost`) and production (`*.pages.dev`).
- [ ] Set **billing alerts at 50%, 80%, and 100%** on Google Cloud, OpenAI, Anthropic, and OpenRouter.
- [ ] Remove any ex-collaborators from GitHub and Cloudflare dashboards.
- [ ] Keep any preview/staging branches behind **Cloudflare Access** if testing private features.

## Incident Response & Key Rotation Runbook
If a key or credential is ever accidentally exposed:
1. **Revoke & rotate immediately** (do not wait):
   - **Google Gemini / Google Calendar OAuth:** [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials)
   - **OpenAI:** [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
   - **Anthropic:** [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys)
   - **OpenRouter:** [openrouter.ai/keys](https://openrouter.ai/keys)
   - **GitHub / Cloudflare:** Revoke active tokens & sessions in account security settings.
2. **Purge from Git history** if committed (`git filter-repo` or BFG Repo-Cleaner) and force-push.
3. **Audit usage logs** on the affected provider dashboard for unexpected spend or traffic spikes.
