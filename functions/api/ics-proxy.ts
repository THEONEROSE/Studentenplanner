// Cloudflare Pages Function: GET /api/ics-proxy?url=<https calendar feed>. Browsers cannot read
// most calendar feeds directly (no CORS), so this fetches allowlisted hosts on the student's behalf.
// The Vite dev server mounts this same handler (vite.config.ts).
import { isAllowedCalendarHost } from '../../src/core/allowlist.ts';

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };

interface Context { request: Request; env: { ALLOWED_ICS_DOMAINS?: string } }

const fail = (status: number, error: string): Response =>
  Response.json({ error }, { status, headers: HEADERS });

function checkTarget(raw: string | null, extraHosts: string): URL | Response {
  if (!raw) return fail(400, 'Missing calendar URL.');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail(400, 'Invalid calendar URL format.');
  }
  if (url.protocol !== 'https:') return fail(400, 'Only HTTPS calendar feed URLs are allowed.');
  if (url.port && url.port !== '443') return fail(400, 'Only standard HTTPS port 443 is allowed.');
  if (url.username || url.password) return fail(400, 'Credentials inside calendar URLs are not allowed.');
  if (!isAllowedCalendarHost(url.hostname, extraHosts)) return fail(403, 'Calendar host is not in the approved education/calendar allowlist.');
  return url;
}

/** Read the body, giving up past MAX_BYTES even when Content-Length is missing or wrong. */
async function readCapped(res: Response): Promise<string | null> {
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES || !res.body) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

export async function onRequest({ request, env }: Context): Promise<Response> {
  if (request.method !== 'GET') return fail(405, 'Method not allowed.');
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return fail(403, 'Cross-origin request blocked.');
  const target = checkTarget(new URL(request.url).searchParams.get('url'), env.ALLOWED_ICS_DOMAINS ?? '');
  if (target instanceof Response) return target;
  try {
    // Workers throw on redirect: 'error', so use 'manual' and refuse 3xx: a redirect could leave the allowlist.
    const upstream = await fetch(target, {
      headers: { Accept: 'text/calendar, text/plain;q=0.9' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (upstream.status >= 300 && upstream.status < 400) return fail(502, 'Calendar feed redirected to another address. Paste the final calendar link instead.');
    if (!upstream.ok) return fail(upstream.status, `Calendar feed returned HTTP ${String(upstream.status)}.`);
    const text = await readCapped(upstream);
    if (text === null) return fail(413, 'Calendar feed exceeds 5 MB limit.');
    if (!text.includes('BEGIN:VCALENDAR')) return fail(422, 'Response is not a valid iCalendar (.ics) feed.');
    return new Response(text, { headers: { ...HEADERS, 'Content-Type': 'text/calendar; charset=utf-8' } });
  } catch (err) {
    return err instanceof Error && err.name === 'TimeoutError'
      ? fail(504, 'Calendar feed timed out after 10 seconds.')
      : fail(502, 'Could not reach calendar feed.');
  }
}
