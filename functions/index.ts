// Cloudflare Pages Function for "/" only: send each visitor to /nl/ or /en/.
// The last site they used wins (the `lang` cookie both apps set), then the browser's language order.

type Lang = 'nl' | 'en';

/** The first of nl/en in Accept-Language, by q-value; English when neither is listed. */
export function preferredLang(acceptLanguage: string | null): Lang {
  const ranked = (acceptLanguage ?? '')
    .split(',')
    .map((part, i) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = Number(params.find((p) => p.trim().startsWith('q='))?.trim().slice(2) ?? '1');
      return { tag, q: Number.isFinite(q) ? q : 0, i };
    })
    .filter((x) => x.q > 0)
    .sort((a, b) => (b.q === a.q ? a.i - b.i : b.q - a.q));
  const hit = ranked.find((x) => x.tag.startsWith('nl') || x.tag.startsWith('en'));
  return hit?.tag.startsWith('nl') === true ? 'nl' : 'en';
}

export function chooseLang(request: Request): Lang {
  const cookie = /(?:^|;\s*)lang=(nl|en)(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1];
  return cookie === 'nl' || cookie === 'en' ? cookie : preferredLang(request.headers.get('accept-language'));
}

export const onRequest = ({ request }: { request: Request }): Response => {
  const url = new URL(request.url);
  return new Response(null, {
    status: 302,
    headers: { Location: `/${chooseLang(request)}/${url.search}`, Vary: 'Accept-Language, Cookie', 'Cache-Control': 'private, no-store' },
  });
};
