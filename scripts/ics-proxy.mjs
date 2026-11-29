import dns from 'node:dns/promises';
import https from 'node:https';
import net from 'node:net';

const MAX_ICS_BYTES = 5 * 1024 * 1024; // 5 MB streaming cap
const FETCH_TIMEOUT_MS = 10_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

export const ALLOWED_CALENDAR_HOSTS = [
  // Google & Microsoft
  'calendar.google.com',
  'outlook.office365.com',
  'outlook.office.com',
  'outlook.live.com',
  // Dutch MBO / HBO / WO & PortaalvoorTalent (ROCvA / ROCvF)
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
  // LMS & Timetabling
  '.instructure.com',
  '.brightspace.com',
  '.blackboard.com',
  '.webuntis.com',
  '.timeedit.net',
  '.icloud.com',
];

export function isAllowedCalendarHost(hostname, extraCsv = process.env.ALLOWED_ICS_DOMAINS || '') {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  const extras = extraCsv
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const rules = [...ALLOWED_CALENDAR_HOSTS, ...extras];

  return rules.some((rule) => {
    if (rule.startsWith('.')) {
      const bare = rule.slice(1);
      return host === bare || host.endsWith(rule);
    }
    return host === rule;
  });
}

const requestTimestamps = [];

export function resetIcsProxyRateLimit() {
  requestTimestamps.length = 0;
}

function isRateLimited(now = Date.now()) {
  while (requestTimestamps.length > 0 && now - requestTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
    requestTimestamps.shift();
  }
  if (requestTimestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  requestTimestamps.push(now);
  return false;
}

function isLocalHostHeader(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return false;
  return /^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i.test(hostHeader.trim());
}

function isSameOriginRequest(req) {
  // Block DNS rebinding via Host header check
  if (req.headers.host && !isLocalHostHeader(req.headers.host)) {
    return false;
  }
  // Block cross-site browser requests (CSRF / cross-origin localhost probing)
  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.hostname !== '127.0.0.1' && parsedOrigin.hostname !== 'localhost') {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

export function isPrivateIP(address) {
  if (net.isIPv4(address)) return isPrivateIPv4(address);
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIPv4(mapped)) return isPrivateIPv4(mapped);
    }
    return false;
  }
  return true;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

/**
 * Fetches an HTTPS URL using a pre-validated IP address (eliminates DNS rebinding TOCTOU)
 * with a strict streaming byte cap and no redirect following.
 */
function fetchPinnedHttps(parsedTarget, pinnedAddress, pinnedFamily) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: 'https:',
        hostname: parsedTarget.hostname,
        port: 443,
        path: `${parsedTarget.pathname}${parsedTarget.search}`,
        method: 'GET',
        headers: {
          Host: parsedTarget.hostname,
          Accept: 'text/calendar, text/plain;q=0.9',
          'User-Agent': 'StudentPlanner-CalendarSync/1.0',
        },
        servername: parsedTarget.hostname,
        timeout: FETCH_TIMEOUT_MS,
        lookup: (_host, _opts, cb) => {
          cb(null, pinnedAddress, pinnedFamily);
        },
      },
      (upstream) => {
        const status = upstream.statusCode || 502;
        if (status >= 300 && status < 400) {
          upstream.resume();
          reject(Object.assign(new Error('Redirects are not permitted.'), { statusCode: 400 }));
          return;
        }
        if (status < 200 || status >= 300) {
          upstream.resume();
          reject(
            Object.assign(new Error(`Calendar feed returned HTTP ${status}.`), {
              statusCode: status,
            })
          );
          return;
        }

        const contentLength = Number(upstream.headers['content-length'] || 0);
        if (contentLength > MAX_ICS_BYTES) {
          upstream.destroy();
          reject(
            Object.assign(new Error('Calendar feed exceeds 5 MB limit.'), { statusCode: 413 })
          );
          return;
        }

        const chunks = [];
        let totalBytes = 0;

        upstream.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_ICS_BYTES) {
            upstream.destroy();
            reject(
              Object.assign(new Error('Calendar feed exceeds 5 MB limit.'), { statusCode: 413 })
            );
            return;
          }
          chunks.push(chunk);
        });

        upstream.on('end', () => {
          resolve(Buffer.concat(chunks).toString('utf8'));
        });

        upstream.on('error', () => {
          reject(Object.assign(new Error('Failed reading calendar feed.'), { statusCode: 502 }));
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(
        Object.assign(new Error('Calendar feed timed out after 10 seconds.'), { statusCode: 504 })
      );
    });

    req.on('error', () => {
      reject(Object.assign(new Error('Could not reach calendar feed.'), { statusCode: 502 }));
    });

    req.end();
  });
}

export async function handleHardenedIcsProxy(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  if (!isSameOriginRequest(req)) {
    sendJson(res, 403, { error: 'Cross-origin or untrusted host request blocked.' });
    return;
  }

  if (isRateLimited()) {
    res.setHeader('Retry-After', '60');
    sendJson(res, 429, { error: 'Too many calendar sync requests. Try again in a minute.' });
    return;
  }

  try {
    const parsedReq = new URL(req.url ?? '', 'http://127.0.0.1');
    const target = parsedReq.searchParams.get('url');
    if (!target) {
      sendJson(res, 400, { error: 'Missing calendar URL.' });
      return;
    }

    let parsedTarget;
    try {
      parsedTarget = new URL(target);
    } catch {
      sendJson(res, 400, { error: 'Invalid calendar URL format.' });
      return;
    }

    if (parsedTarget.protocol !== 'https:') {
      sendJson(res, 400, { error: 'Only HTTPS calendar feed URLs are allowed.' });
      return;
    }
    if (parsedTarget.port && parsedTarget.port !== '443') {
      sendJson(res, 400, { error: 'Only standard HTTPS port 443 is allowed.' });
      return;
    }
    if (parsedTarget.username || parsedTarget.password) {
      sendJson(res, 400, { error: 'Credentials inside calendar URLs are not allowed.' });
      return;
    }

    const hostname = parsedTarget.hostname.toLowerCase();
    const unbracketed = hostname.startsWith('[') && hostname.endsWith(']')
      ? hostname.slice(1, -1)
      : hostname;

    if (
      unbracketed === 'localhost' ||
      unbracketed.endsWith('.local') ||
      unbracketed.endsWith('.internal') ||
      (net.isIP(unbracketed) && isPrivateIP(unbracketed))
    ) {
      sendJson(res, 403, { error: 'Blocked private or local hostname.' });
      return;
    }

    if (!isAllowedCalendarHost(unbracketed)) {
      sendJson(res, 403, {
        error:
          'Calendar host is not in the approved education/calendar allowlist (PortaalvoorTalent/MyX, Eduarte, Outlook, Google Calendar, Canvas, etc.).',
      });
      return;
    }

    const records = await dns.lookup(unbracketed, { all: true });
    if (!records.length || records.some((r) => isPrivateIP(r.address))) {
      sendJson(res, 403, { error: 'Calendar host resolves to a restricted network address.' });
      return;
    }

    const pinned = records[0];
    const icsText = await fetchPinnedHttps(parsedTarget, pinned.address, pinned.family);

    if (!icsText.includes('BEGIN:VCALENDAR')) {
      sendJson(res, 422, { error: 'Response is not a valid iCalendar (.ics) feed.' });
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.end(icsText);
  } catch (err) {
    const status =
      err && typeof err === 'object' && 'statusCode' in err && typeof err.statusCode === 'number'
        ? err.statusCode
        : 502;
    const safeMessage =
      err && typeof err === 'object' && 'statusCode' in err && err instanceof Error
        ? err.message
        : 'Could not reach calendar feed.';
    sendJson(res, status, { error: safeMessage });
  }
}
