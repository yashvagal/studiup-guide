// /go/<exam>?to=web|play&from=<page>: sends readers to the app with tracking tags and counts the click.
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
  const dest = new URL(target);
  if (to === 'play') {
    dest.searchParams.set('referrer', `utm_source=studiup_guide&utm_medium=${from.split('-')[0]}&utm_campaign=${from}`);
  } else {
    dest.searchParams.set('utm_source', 'studiup_guide');
    dest.searchParams.set('utm_medium', from.split('-')[0]);
    dest.searchParams.set('utm_campaign', from);
  }
  // Click counting (Workers Analytics Engine, free tier). Skipped if the binding isn't set up.
  try {
    env.GO_CLICKS?.writeDataPoint({ blobs: [exam, to, from], indexes: [exam] });
  } catch { /* never block the redirect */ }
  return new Response(null, { status: 302, headers: { Location: dest.toString(), 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
