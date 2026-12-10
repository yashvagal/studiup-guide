// Link check on the built site (dist/). Internal links must resolve; external links are tried with HEAD/GET.
// Usage: node checks/check-links.mjs [--external]
import { readdirSync, readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../build/lib.mjs';

const DIST = join(ROOT, 'dist');
const EXTERNAL = process.argv.includes('--external');
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') && files.push(p); } })(DIST);

const bad = [];
const external = new Map();
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const page = file.replace(DIST, '').replace(/index\.html$/, '');
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
    if (href.startsWith('mailto:') || href.startsWith('#')) continue;
    if (href.startsWith('/go/')) continue; // handled by the /go/ function
    if (href.startsWith('/')) {
      const path = href.split(/[?#]/)[0];
      const target = path.endsWith('/') ? join(DIST, path, 'index.html') : join(DIST, path);
      if (!existsSync(target)) bad.push(`${page} -> ${href} (missing)`);
    } else if (/^https?:\/\//.test(href) && !href.includes('studiup-guide.pages.dev') && !href.includes('guide.studiup.app')) {
      if (!external.has(href)) external.set(href, page);
    }
  }
}
const deadExternal = [];
if (EXTERNAL) {
  const UA = 'Mozilla/5.0 (compatible; StudiUpGuideLinkCheck/1.0; +https://guide.studiup.app/about/)';
  const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 StudiUpGuideLinkCheck/1.0';
  for (const [url, page] of external) {
    try {
      let r = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      // Many sites answer HEAD (or robots) with 403/404/405 while the page works in a browser: confirm with a browser-like GET.
      if ([403, 404, 405, 410].includes(r.status)) r = await fetch(url, { headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (r.status === 404 || r.status === 410) deadExternal.push(`${page} -> ${url} (HTTP ${r.status})`);
    } catch (e) { /* timeouts and bot walls are not proof a link is dead */ }
  }
  mkdirSync(join(ROOT, 'data/state'), { recursive: true });
  writeFileSync(join(ROOT, 'data/state/link-check.json'), JSON.stringify({ date: new Date().toISOString().slice(0, 10), checked: external.size, dead: deadExternal }, null, 1) + '\n');
}
console.log(`links: ${files.length} pages, ${external.size} external links${EXTERNAL ? ` checked, ${deadExternal.length} dead` : ''}`);
for (const b of bad) console.log(`FAIL  ${b}`);
for (const d of deadExternal) console.log(`dead  ${d}`);
if (bad.length) process.exit(1);
