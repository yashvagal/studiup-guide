// /go/<exam>?to=web|play&from=<page>: sends readers to the app (clean address, no tracking tags) and counts the click.
// Only exams and targets listed in config/links.json are allowed (no open redirect).
import links from '../../config/links.json';

export const onRequestHead = (ctx) => onRequestGet(ctx);

export async function onRequestGet({ params, request, env }) {
  const url = new URL(request.url);
  const exam = String(params.exam || '').toLowerCase();
  const to = url.searchParams.get('to') === 'play' ? 'play' : 'web';
  const from = (url.searchParams.get('from') || 'unknown').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'unknown';
  const entry = links[exam];
  const target = entry && (entry[to] || entry.web);
  if (!target) return Response.redirect(new URL('/', url).toString(), 302);
  // No tracking tags on the destination (Yash, Dec 5): readers land on a clean address.
  // Clicks are counted here instead, and the destination still sees guide.studiup.app as the referrer.
  const dest = new URL(target);
  // Click counting (Workers Analytics Engine, free tier). Skipped if the binding isn't set up.
  try {
    env.GO_CLICKS?.writeDataPoint({ blobs: [exam, to, from], indexes: [exam] });
  } catch { /* never block the redirect */ }
  return new Response(null, { status: 302, headers: { Location: dest.toString(), 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
