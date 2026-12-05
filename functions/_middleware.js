// Off switch level 3: set the SITE_OFF environment variable to "1" in Cloudflare Pages
// (Settings > Variables) and every page except the editorial policy shows "back soon".
// Remove it (or set "0") and redeploy to bring the site back.
export async function onRequest({ request, env, next }) {
  if (env.SITE_OFF === '1') {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/about') && !/\.(css|js|woff2|svg)$/.test(pathname)) {
      return new Response(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Back soon | StudiUp Guide</title><body style="font:18px/1.6 system-ui;margin:0;display:grid;place-items:center;min-height:100vh;padding:24px;text-align:center"><div><h1>Back soon.</h1><p>StudiUp Guide is paused while we check a few things. Meanwhile, the official exam sites have every date and fee.</p><p><a href="https://studiup.app/">studiup.app</a></p></div>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '3600', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } }
      );
    }
  }
  return next();
}
