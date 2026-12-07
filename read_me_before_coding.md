# Read Me Before Coding

Read this file before adding features, editing modules, or shipping changes in StudentPlanner. Update this file whenever a new bug, edge case, build failure, or security defect is discovered.

## Mandatory Engineering Workflow

1. **Typed core, thin UI**: Domain logic lives in `src/core/*.ts` as plain typed functions with no React and no I/O beyond `fetch`. Views in `src/components/` only render state and call core functions. Do not add another layer (services, modules, adapters) without a second caller that needs it.
2. **CLI-first verification**: `cli/studentplanner.ts` calls the same core. Add or change a feature there first (`npm run cli -- <command>`), test normal and edge cases, then wire the UI.
3. **Types over branches**: Model variants as discriminated unions (`Result<T>`, `Feed`, `Command`, `Provider`) and handle them with an exhaustive `switch`. ESLint fails on a missing case. Parse untrusted input once at the edge (`src/core/state.ts`, `src/core/ics.ts`) and trust the types after that.
4. **Lint is the guardrail**: `eslint.config.ts` runs typescript-eslint `strictTypeChecked` with `noInlineConfig`, so `eslint-disable` comments are ignored. Fix the code, or change the config in review with a reason. Size limits (220 lines per file, complexity 20, depth 3) exist to keep files readable; split by responsibility when you hit them.
5. **Two sites, one app**: `nl/index.html` and `en/index.html` are separate pages with their own `<html lang>`, title, meta, manifest and social image; the app reads the language from `<html lang>`. `/` is redirected server-side by `functions/index.ts` (cookie `lang`, then Accept-Language). Change page meta in both files.
6. **Every visible string goes in both dictionaries**: `src/core/i18n/en.ts` and `nl.ts`. The Dutch file is typed against the English one, so a missing key fails the build, and `tests/i18n.test.ts` fails when a Dutch string is still the English text. Never write UI text inline in a component, and never mix languages in one string (no "Connect calendar (Agenda koppelen)").
7. **`npm run check` before every push**: lint, tests (`node --test`), typecheck and build.
8. **Log every issue here**: When anything breaks in build, tests, deploy or review, add an entry below with the root cause and prevention check before closing the task. Entries that name removed files are kept for the lesson; the note under each says where the rule lives now.

## Issue Log

### 1. Cloudflare Pages `npm ci` lockfile mismatch
- **Symptom**: Cloudflare Pages build failed with `npm error code EUSAGE` because `package.json` pinned older versions (`react@19.1.0`, `vite@6.3.5`, `tailwindcss@4.1.4`) than `package-lock.json`.
- **Root cause**: `package.json` was manually edited without regenerating or matching `package-lock.json`.
- **Prevention**: Keep `package.json` and `package-lock.json` strictly in sync. Run `npm ci --dry-run` before every commit that touches dependencies.

### 2. Deprecated Gemini model rejected for new users
- **Symptom**: `models/gemini-2.5-pro is no longer available to new users`.
- **Root cause**: Default Gemini model ID in `src/services/ai.ts` pointed to a retired model.
- **Prevention**: Use `gemini-3.1-pro-preview` and keep backward-compatible ID migration when retiring model options.

### 3. Google OAuth `403 access_denied`
- **Symptom**: Google Calendar OAuth sign-in blocked with `403 access_denied` in production.
- **Root cause**: OAuth consent screen was still in Testing mode without the student account added as a test user and without completed Branding.
- **Prevention**: Verify OAuth Branding, Publishing Status, and authorized JavaScript origins before testing live sign-in.
- **Now**: Google sign-in was removed in issue 23; Google Calendar syncs from its secret `.ics` address.

### 4. `ensureGoogleGsiLoaded()` retry deadlock on failed script load
- **Symptom**: If `https://accounts.google.com/gsi/client` fails to load once, subsequent clicks hang forever.
- **Root cause**: `script.onerror` reset `gsiLoadPromise = null` without removing the failed `<script>` element from the DOM, so retry attached listeners to a dead node.
- **Prevention**: Always call `script.remove()` inside `onerror` before clearing cached loader promises.
- **Now**: The GSI loader was removed in issue 23.

### 5. Prompt-injection delimiter breakout in AI context
- **Symptom**: Untrusted calendar event titles containing `</untrusted_calendar_and_student_data>` can break out of the data fence inside the system prompt.
- **Root cause**: Raw calendar titles were interpolated into `<untrusted_calendar_and_student_data>` without neutralizing closing tags.
- **Prevention**: Sanitize `</?untrusted_calendar_and_student_data>` in `src/modules/brief/index.mjs` (`buildSafeContext`) and any AI prompt builder before interpolation.
- **Now**: `aiContext` in `src/core/brief.ts`; tested in `tests/core.test.ts`.

### 6. Orphaned Canvas `courseId` and within-batch duplicate course IDs
- **Symptom**: Canvas events lost their course pill when a student already had a manually created course with the same code, or duplicate course IDs were inserted when two Canvas tags normalized to the same slug.
- **Root cause**: Course import skipped existing codes without returning a `courseIdRemap` map for events, and `existingIds` was not updated inside the batch loop.
- **Prevention**: Always import courses through `src/modules/courses/index.mjs` (`importCoursesBatch`) and pass its `idRemap` into `src/modules/agenda/index.mjs` (`importEventsBatch`).
- **Now**: `applyImport` in `src/core/planner.ts` remaps courses by code; see INVARIANTS.md §3.

### 7. Zero-duration or inverted Canvas event times
- **Symptom**: All-day `VALUE=DATE` Canvas deadlines or events missing `DTEND` produced `09:00-09:00` or inverted `endTime < startTime` ranges, breaking clash and free-window math.
- **Root cause**: `endTime` fell back directly to `start.time` without checking `endTime > startTime`.
- **Prevention**: Normalize `endTime` in `src/modules/canvas/index.mjs` and `src/modules/agenda/index.mjs` so `endTime` is always strictly after `startTime` (default +30 min, capped at `23:59`).
- **Now**: `parseEvent` in `src/core/state.ts` and `endTimeOf` in `src/core/ics.ts`.

### 8. Unvalidated `sessionStorage` API keys shape
- **Symptom**: Corrupted `sessionStorage` (`"null"` or `"[]"`) could pass non-object `apiKeys` into `DashboardState` and crash property lookups.
- **Root cause**: `JSON.parse` output was forwarded without checking plain-object shape and string values.
- **Prevention**: Validate `sessionApiKeys` into a plain `Record<string, string>` inside state validation (`src/modules/state/index.mjs`).
- **Now**: API keys are no longer part of `State`; `App.tsx` reads them from their own `sessionStorage` key.

### 9. Interactive `git push` hangs in headless terminal
- **Symptom**: Running `git push` from a non-interactive shell stalls waiting for GitHub credentials.
- **Root cause**: Credentials are stored in GitHub Desktop rather than an interactive CLI credential helper.
- **Prevention**: Commit locally, show diffs/status, and let the user push from GitHub Desktop.

### 10. Boolean CLI flags swallowing the next positional command
- **Symptom**: Running `cli/studentplanner.mjs --store <path> --json course add ...` failed with `Unknown command: add`.
- **Root cause**: `parseArgs` treated `--json` as a value-taking flag and consumed `course` as its value.
- **Prevention**: Declare boolean flags explicitly in `BOOLEAN_FLAGS` so they never consume the following positional argument.
- **Now**: the boolean flag list in `parseArgs`, `cli/studentplanner.ts`.

### 11. Top-level `node:*` imports in browser-shared modules break Vite builds
- **Symptom**: Vite build failed with `fileURLToPath is not exported by "__vite-browser-external"` when `src/utils/schedule.ts` imported `src/modules/agenda/index.mjs`.
- **Root cause**: Standalone Node CLI entrypoints used top-level `node:path` and `node:url` imports inside modules shared with the browser bundle.
- **Prevention**: Use `globalThis.crypto.randomUUID()` and lazy dynamic `import(/* @vite-ignore */ 'node:...')` inside `typeof process !== 'undefined'` guards in any module imported by both Node and Vite.
- **Now**: The core has no `node:*` imports at all; only `cli/`, `tests/` and `vite.config.ts` use Node APIs.



### 12. Encoded-backslash traversal fell through to SPA fallback (200 instead of 403)
- **Symptom**: `tests/security.test.mjs` subtest "Blocks static path traversal prefix collisions and malformed URIs" expected 403 for `/%2e%2e%5cdist-secret/file.txt` and got 200.
- **Root cause**: The WHATWG URL parser does not treat `%2e%2e%5cdist-secret` as a `..` segment, so `decodeURIComponent` yields `/..\dist-secret/file.txt`. On POSIX `\` is not a separator, so `path.resolve` stays inside `dist/`, `fs.stat` fails, and the SPA fallback serves `index.html` with 200. On Windows the same input resolves to the sibling `dist-secret/` directory, so the guard's behaviour depended on the host OS.
- **Prevention**: `createAppServer` in `server.mjs` rejects any decoded static path containing `\` or NUL with 403 before resolving it. Never rely on `path.resolve` alone for traversal checks on decoded user input; test traversal payloads with both `/` and `\` separators.
- **Now**: `server.mjs` was removed in issue 23; Cloudflare Pages serves static files.

### 13. Self-hosted font subsets inlined as `data:` URIs were blocked by CSP
- **Symptom**: After switching Manrope from Google Fonts to `@fontsource-variable/manrope`, Lighthouse reported a console error and CSP inspector issue: `Loading the font 'data:font/woff2;base64,...' violates ... font-src`.
- **Root cause**: Vite inlines assets under 4 KB (`build.assetsInlineLimit`) as base64 `data:` URIs. One small unicode-range subset fell under the limit, and the CSP `font-src 'self' https://fonts.gstatic.com` (correctly) does not allow `data:`.
- **Prevention**: `vite.config.ts` excludes font files from inlining via a function-form `assetsInlineLimit`. Never fix this by adding `data:` to `font-src`. After any font or asset change, run `grep -c "data:font" dist/assets/*.css` (expect 0) and check Lighthouse `errors-in-console`.
- **Now**: Self-hosted fonts were removed in issue 23 (system font stack), so there is nothing to inline.

### 14. Lighthouse SEO: `robots.txt` served as HTML (soft 200)
- **Symptom**: Lighthouse SEO scored 91 with "robots.txt is not valid — 28 errors found".
- **Root cause**: No `robots.txt` existed, so the SPA fallback in `server.mjs` (and Cloudflare Pages) returned `index.html` with status 200 for `/robots.txt`.
- **Prevention**: `robots.txt` and `sitemap.xml` are emitted at build time by `scripts/seo-plugin.mjs` with the absolute URL from `SITE_URL` (default `https://studentplanner.pages.dev`). Set `SITE_URL` in the Cloudflare Pages env vars when the domain changes. Run `npm run lighthouse` before shipping UI changes; CI asserts SEO, accessibility and best practices ≥ 0.95 and performance ≥ 0.9.
- **Now**: `scripts/seo-plugin.ts`.

### 15. `--ink-muted` failed WCAG AA contrast on tinted cards
- **Symptom**: Lighthouse accessibility flagged 10.5px muted labels at 4.43:1 on `#e6f1fc` cards.
- **Root cause**: Default theme `--ink-muted: #6e6e73` sits just under 4.5:1 on light-blue tinted surfaces.
- **Prevention**: Default theme now uses `#636366`. When adding a theme or tint, check muted text against the tinted backgrounds, not only the page background. Lighthouse only audits the default theme, so other themes need a manual check.

### 16. Header popover rendered underneath page cards
- **Symptom**: The Settings popover (`z-50`) drew behind the Home cards on desktop and mobile.
- **Root cause**: The header's fade-in animation used `animation-fill-mode: both`, leaving a `transform` on the controls wrapper. That creates a stacking context, so the popover's `z-50` only applied inside it and later siblings (`main`) painted on top.
- **Prevention**: Entrance animations use `backwards` fill so no transform lingers, and `<header>` is `relative z-30`. Popovers use an opaque `var(--bg-card)` background: translucent panels and bars let card text bleed through wherever `backdrop-filter` isn't applied.
- **Now**: The header popover was removed in issue 23.

### 17. Header fade-in cost 10 Lighthouse performance points
- **Symptom**: Performance dropped from 100 to ~90; LCP went from 1.4 s to 3.6 s while FCP stayed at 1.4 s.
- **Root cause**: The greeting `<h1>` is the LCP element. Wrapping it in `.reveal` (starts at `opacity: 0`) made Chrome record LCP only after the fade finished.
- **Prevention**: Never fade in the LCP element (the greeting). Entrance fades are fine on the header controls and tab nav. Run `npm run lighthouse` after adding any entrance animation.
- **Now**: Entrance animations were removed in issue 23.

### 18. `backdrop-filter` stripped from the production CSS (blur never worked in Chrome/Firefox)
- **Symptom**: Glass/blur surfaces (bottom bar, segmented nav, command palette) rendered as flat translucent fills in Chrome; card text showed through crisply. Computed `backdrop-filter` was `none`.
- **Root cause**: Tailwind v4's Lightning CSS pass drops the unprefixed `backdrop-filter` when the source also declares `-webkit-backdrop-filter`, leaving only the WebKit-prefixed one, which Chrome and Firefox ignore. It also evaluates `@supports not (backdrop-filter …)` at build time and inlined that fallback as an unconditional rule.
- **Prevention**: In `src/index.css` write only the unprefixed `backdrop-filter`; the build adds the `-webkit-` prefix itself. Don't use `@supports` for backdrop-filter fallbacks; keep glass backgrounds opaque enough (≥ 0.7 alpha) to stay readable without blur. Check `dist/assets/*.css` contains both properties after a build.
- **Now**: Glass and `backdrop-filter` were removed in issue 23 (static navbar).

### 19. iOS 27 kit blue fails WCAG AA for text
- **Symptom**: Matching the Apple iOS 27 Figma kit exactly would put `Accents/Blue` #0088ff behind white button labels (3.52:1) and on the selected tab-bar label over `Fills - Vibrant/Tertiary` #ededed (3.01:1). Both are below the 4.5:1 that small text needs.
- **Root cause**: Apple's kit is tuned for SF Pro on device; its accent is not meant to carry small text.
- **Prevention**: Use the kit blue (#0088ff light, #0091ff dark) only for non-text UI: focus ring, selection, utility tab tints. Keep #0071e3 for filled buttons and #0062c4 for the selected tab-bar label in light mode. Re-check contrast with Lighthouse after any token change.

### 20. Dark-mode contrast failures (blue buttons, muted text, light glass in Noir/Editorial/Arcade)
- **Symptom**: In dark mode, white labels on `--accent-primary` #0a84ff were 3.65:1 (Connect button, AI chat bubble, selected tabs in Notebook/Japandi/Riviera/Seventies); `--ink-muted` #8e8e93 was 4.27:1 on #2c2c2e panels; Noir/Editorial/Arcade desktop tab bars rendered as light-grey glass with light text (1.1 to 1.3:1).
- **Root cause**: Lighthouse CI only audits light mode. The shared dark overlay used Apple's display colours, which aren't AA-safe behind white text. It also skips Noir/Editorial/Arcade, which never set `--material-surface`, so they inherited the light `:root` glass.
- **Prevention**: Any token behind white text needs 4.5:1 against #fff (dark-mode blue is #0071e3, green #1f7a35, orange #c93400). Every theme that opts out of the shared dark overlay must set `--material-surface`, `--material-specular` and `--bevel-*`. Run an axe colour-contrast pass over all 8 themes in dark mode after a token change; Lighthouse alone won't catch it.
- **Now**: Only light and dark remain; tokens in `src/index.css`. Run axe in both after a token change.

### 21. MyTimetable links that redirect, or start with `webcal://`, failed silently
- **Symptom**: Found while building the MyTimetable sync. Several universities serve MyTimetable on two hosts where one 301-redirects to the other (`rooster.ru.nl` → `persoonlijkrooster.ru.nl`, `mytimetable.uva.nl` → `rooster.uva.nl`, `mytimetable.hva.nl` → `rooster.hva.nl`). The ICS proxy fetches with `redirect: 'error'`, so an alias link returned 502 "Could not reach calendar feed". Separately, "Connect calendar" often hands out `webcal://` links, and `validateState` keeps only `https://` URLs, so a pasted webcal link vanished on reload.
- **Root cause**: Following redirects would let an allowlisted host bounce the proxy anywhere, so the proxy correctly refuses them. The client never rewrote alias hosts or the webcal scheme before fetching or saving.
- **Prevention**: `normalizeFeedUrl` in `src/modules/mytimetable/index.mjs` rewrites `webcal://` to `https://` and alias hosts to the canonical host (the redirects keep path and query, checked with curl), and the Sync card stores the normalized URL after a successful sync. When adding a university, record any alias host in `aliases` and in `scripts/calendar-allowlist.mjs`; `tests/modules/mytimetable.test.mjs` fails if a host is missing from the allowlist.
- **Now**: `normalizeFeedUrl` in `src/core/mytimetable.ts`; the allowlist imports `MYTIMETABLE_HOSTS`, so a new host cannot be missed.

### 22. Every live calendar sync failed: Cloudflare rejects `fetch(..., { redirect: 'error' })`
- **Symptom**: On the deployed site, `/api/ics-proxy` returned 502 "Could not reach calendar feed." for every URL, including a public Google Calendar feed. Locally (Node) the same function worked, so tests and the local dev server never showed it. Present since the proxy was added (2026-11-29).
- **Root cause**: The Workers runtime throws `TypeError: Invalid redirect value, must be one of "follow" or "manual" ("error" won't be implemented since it does not make sense at the edge…)` before sending the request. The function's catch-all turned that into the generic 502. Reproduced with `wrangler pages dev` (workerd).
- **Prevention**: `functions/api/ics-proxy.js` uses `redirect: 'manual'` and refuses any 3xx itself, so redirects are still never followed. `tests/contracts.test.mjs` emulates the Workers rule and fails if `'error'` comes back. Test changes to `functions/` with `npx wrangler pages dev dist` before merging, and check one real feed on the live site after deploy.
- **Now**: `functions/api/ics-proxy.ts`; `tests/proxy.test.ts` fails if `redirect` is anything but `'manual'`.

### 23. Codebase grew to ~12.8k lines with parallel implementations of the same logic
- **Symptom**: Three ICS parsers (Canvas, generic, MyTimetable), two proxies (Node server and Cloudflare function), duplicated validators and seed data in `src/modules/` and `src/utils/`, eight themes with per-theme overrides, and a `run()`/stdin contract on every module that only tests used. Bugs such as issues 7, 20 and 22 had to be fixed in more than one place, and some were only fixed in one.
- **Root cause**: Each feature added its own layer instead of reusing the one before it. The JS modules had hand-written `.d.mts` files, so types and code drifted.
- **Prevention**: One typed core in `src/core/`, one parser per format, one proxy handler (also mounted in Vite), and discriminated unions with exhaustive switches enforced by `@typescript-eslint/switch-exhaustiveness-check`. `noInlineConfig` stops lint suppressions. Removed features: Google OAuth and the MS Graph token paste (ICS links remain), `server.mjs` and the portable pack, six of eight themes, quote banner, streak, Pomodoro timer, command palette, the 30/hour AI quota. Do not bring any of these back without a user asking for it.

### 24. Dark themes flashed light on load; tab switches felt choppy
- **Symptom**: Reported 2026-12-07: switching tabs or ticking off a task jumped without transition. After adding eight themes back (user request, overriding the cut in issue 23), screenshots of Donker, Middernacht and Koffie showed a light page for the first frames.
- **Root cause**: `data-theme` was only set in a React effect, so the first paint always used the light tokens; a body colour transition stretched that flash out. Tab and task changes were plain state updates with no animation.
- **Prevention**: `public/theme.js` runs blocking in the `<head>` of both sites and sets `data-theme` from storage before first paint (it is in the service worker's APP_SHELL). No colour transitions on body or cards. Tab and task changes go through `smooth()` in `src/components/ui.tsx` (View Transitions, skipped under reduced motion). New themes need a block in `src/index.css`, an entry in `THEMES` (and `DARK_THEMES` if dark), names in both i18n files, and an axe pass in every theme.
