import {
  ALLOWED_CALENDAR_HOSTS,
  isAllowedCalendarHost,
} from '../../scripts/calendar-allowlist.mjs';

export { ALLOWED_CALENDAR_HOSTS };

const MAX_ICS_BYTES = 5 * 1024 * 1024; // 5 MB streaming cap
const FETCH_TIMEOUT_MS = 10_000;

function jsonError(status, error) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

// Contract parity: return 405 JSON for unsupported methods (POST, PUT, DELETE, etc.)
export async function onRequest(context) {
  if (context.request.method !== 'GET') {
    return jsonError(405, 'Method not allowed.');
  }
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  const { request, env } = context;

  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return jsonError(403, 'Cross-origin request blocked.');
  }

  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('url');
  if (!target) {
    return jsonError(400, 'Missing calendar URL.');
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(target);
  } catch {
    return jsonError(400, 'Invalid calendar URL format.');
  }

  if (parsedTarget.protocol !== 'https:') {
    return jsonError(400, 'Only HTTPS calendar feed URLs are allowed.');
  }
  if (parsedTarget.port && parsedTarget.port !== '443') {
    return jsonError(400, 'Only standard HTTPS port 443 is allowed.');
  }
  if (parsedTarget.username || parsedTarget.password) {
    return jsonError(400, 'Credentials inside calendar URLs are not allowed.');
  }
  if (!isAllowedCalendarHost(parsedTarget.hostname, env?.ALLOWED_ICS_DOMAINS || '')) {
    return jsonError(
      403,
      'Calendar host is not in the approved education/calendar allowlist.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(parsedTarget.toString(), {
      headers: { Accept: 'text/calendar, text/plain;q=0.9' },
      // Workers reject redirect: 'error' ("does not make sense at the edge") and throw on every
      // call, so use 'manual' and refuse 3xx ourselves: following one could leave the allowlist.
      redirect: 'manual',
      signal: controller.signal,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      return jsonError(
        502,
        'Calendar feed redirected to another address. Paste the final calendar link instead.'
      );
    }
    if (!upstream.ok) {
      return jsonError(upstream.status, `Calendar feed returned HTTP ${upstream.status}.`);
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_ICS_BYTES) {
      return jsonError(413, 'Calendar feed exceeds 5 MB limit.');
    }

    const reader = upstream.body?.getReader();
    if (!reader) {
      return jsonError(502, 'Empty response from calendar feed.');
    }

    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_ICS_BYTES) {
        await reader.cancel();
        return jsonError(413, 'Calendar feed exceeds 5 MB limit.');
      }
      chunks.push(value);
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }

    const icsText = new TextDecoder('utf-8').decode(merged);
    if (!icsText.includes('BEGIN:VCALENDAR')) {
      return jsonError(422, 'Response is not a valid iCalendar (.ics) feed.');
    }

    return new Response(icsText, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return jsonError(504, 'Calendar feed timed out after 10 seconds.');
    }
    return jsonError(502, 'Could not reach calendar feed.');
  } finally {
    clearTimeout(timer);
  }
}
