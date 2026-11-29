const MAX_ICS_BYTES = 5 * 1024 * 1024; // 5 MB streaming cap

const ALLOWED_CALENDAR_HOSTS = [
  'calendar.google.com',
  'outlook.office365.com',
  'outlook.office.com',
  'outlook.live.com',
  '.myx.nl',
  '.eduarte.nl',
  '.rocva.nl',
  '.rocf.nl',
  '.talnet.nl',
  '.xedule.nl',
  '.somtoday.nl',
  '.magister.net',
  '.zermelo.nl',
  '.osiris-student.nl',
  '.datanose.nl',
  '.instructure.com',
  '.brightspace.com',
  '.blackboard.com',
  '.webuntis.com',
  '.timeedit.net',
  '.icloud.com',
];

function isAllowedHost(hostname, extraCsv = '') {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  const extras = extraCsv
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...ALLOWED_CALENDAR_HOSTS, ...extras].some((rule) =>
    rule.startsWith('.') ? host === rule.slice(1) || host.endsWith(rule) : host === rule
  );
}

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

export async function onRequestGet(context) {
  const { request, env } = context;

  // Block cross-site probing of the proxy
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
  if (!isAllowedHost(parsedTarget.hostname, env?.ALLOWED_ICS_DOMAINS || '')) {
    return jsonError(
      403,
      'Calendar host is not in the approved education/calendar allowlist.'
    );
  }

  try {
    const upstream = await fetch(parsedTarget.toString(), {
      headers: { Accept: 'text/calendar, text/plain;q=0.9' },
      redirect: 'error',
    });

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
  } catch {
    return jsonError(502, 'Could not reach calendar feed.');
  }
}
