// Source check: opens each official page and confirms every date, deadline and fee value appears on it.
// Gate (push/PR):  node checks/check-sources.mjs --changed "<space separated changed files>"
//                  Facts in changed facts files and changed news posts must match, or the build fails.
// Daily upkeep:    node checks/check-sources.mjs --all --update
//                  Re-checks everything. A value no longer on a page that otherwise loaded is marked "rechecking"
//                  at once (the site shows "Being re-checked, see LSAC" instead of a stale value). When a page
//                  can't be read (bot wall, empty shell, none of its values found), the value keeps its last
//                  confirmed state for up to MISS_LIMIT daily runs before it is marked; matching values get today's date.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, exams, facts, posts, todayET, sources, domainAllowed, fingerprint, readVerified } from '../build/lib.mjs';

const args = process.argv.slice(2);
const ALL = args.includes('--all');
const UPDATE = args.includes('--update');
const changedArg = args.includes('--changed') ? args[args.indexOf('--changed') + 1] || '' : '';
const changed = new Set(changedArg.split(/\s+/).filter(Boolean));
// Cloudflare build: check whatever the newest commit changed.
if (args.includes('--since-last-commit')) {
  for (const cmd of [['diff', '--name-only', 'HEAD~1', 'HEAD'], ['show', '--name-only', '--pretty=format:', 'HEAD']]) {
    try { execFileSync('git', cmd, { cwd: ROOT }).toString().split('\n').filter(Boolean).forEach((f) => changed.add(f)); break; } catch { /* shallow clone: try the next way */ }
  }
  console.log(`checking ${changed.size} changed file(s)`);
}
const TODAY = todayET();
const SRC = sources();
const UA = 'Mozilla/5.0 (compatible; StudiUpGuideFactCheck/1.0; +https://guide.studiup.app/about/)';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 StudiUpGuideFactCheck/1.0';
const RECORD = args.includes('--record');

const cache = new Map();
async function pageText(url) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    let type = '';
    let buf;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      type = r.headers.get('content-type') || '';
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e) {
      // Some official sites refuse Node's fetch; curl usually gets through.
      try {
        buf = execFileSync('curl', ['-sSL', '--compressed', '--max-time', '40', '-A', BROWSER_UA, '-H', 'Accept-Language: en-US,en;q=0.9', url], { maxBuffer: 64 * 1024 * 1024 });
        type = url.toLowerCase().includes('.pdf') ? 'application/pdf' : 'text/html';
      } catch { throw e; }
    }
    let text;
    if (type.includes('pdf') || url.toLowerCase().includes('.pdf')) {
      const tmp = join(process.env.RUNNER_TEMP || '/tmp', `src-${Math.abs(hash(url))}.pdf`);
      writeFileSync(tmp, buf);
      text = pdfText(tmp);
    } else {
      text = htmlText(buf.toString('utf8'));
    }
    return norm(text);
  })();
  cache.set(url, p);
  return p;
}
// PDF text: pdftotext where installed (GitHub Actions), otherwise Python pdfminer (Cloudflare build image).
function pdfText(file) {
  try { return execFileSync('pdftotext', ['-q', file, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8'); } catch { /* not installed */ }
  const py = ['-c', 'import sys;from pdfminer.high_level import extract_text;print(extract_text(sys.argv[1]))', file];
  try { return execFileSync('python3', py, { maxBuffer: 64 * 1024 * 1024 }).toString('utf8'); } catch { /* not installed */ }
  execFileSync('python3', ['-m', 'pip', 'install', '--quiet', '--user', 'pdfminer.six==20231228'], { stdio: 'ignore' });
  return execFileSync('python3', py, { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
}
// A page that blocks automated visitors often answers 200 with a challenge or an empty app shell.
const BLOCKED = /client challenge|javascript is disabled|enable javascript|just a moment\.\.\.|access denied|are you a robot|verify you are human|request unsuccessful/;
const looksBlocked = (text) => text.length < 1500 || BLOCKED.test(text.slice(0, 4000));
const curlCache = new Map();
async function pageTextCurl(url) {
  if (!curlCache.has(url)) curlCache.set(url, (async () => {
    const buf = execFileSync('curl', ['-sSL', '--compressed', '--max-time', '40', '-A', BROWSER_UA, '-H', 'Accept-Language: en-US,en;q=0.9', '-H', 'Accept: text/html,application/xhtml+xml', url], { maxBuffer: 64 * 1024 * 1024 });
    if (url.toLowerCase().includes('.pdf')) { const tmp = join(process.env.RUNNER_TEMP || '/tmp', `src-c-${Math.abs(hash(url))}.pdf`); writeFileSync(tmp, buf); return norm(pdfText(tmp)); }
    return norm(htmlText(buf.toString('utf8')));
  })());
  return curlCache.get(url);
}
const htmlText = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&#8217;/g, "'").replace(/&ndash;|&mdash;/g, '-')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
const norm = (s) => s.normalize('NFKC').replace(/[‐-―]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\*\*/g, '').replace(/\s+/g, ' ').toLowerCase();
// A match must not be part of a longer number: "2/3/2027" must not match inside "12/3/2027".
function contains(text, needle) {
  const n = norm(needle);
  let i = text.indexOf(n);
  while (i !== -1) {
    const before = text[i - 1] || ' ';
    const after = text[i + n.length] || ' ';
    const digitEdge = (/\d/.test(n[0]) && /\d/.test(before)) || (/\d/.test(n[n.length - 1]) && /\d/.test(after));
    if (!digitEdge) return true;
    i = text.indexOf(n, i + 1);
  }
  return false;
}

// All matches of all facts that cite this URL: if none of them is on the page, the page didn't load as a
// person would see it (a different variant, a bot wall), which says nothing about whether a value changed.
const urlMatches = new Map();
for (const e of exams()) for (const f of facts(e.slug).facts) urlMatches.set(f.source_url, [...(urlMatches.get(f.source_url) || []), ...f.match]);
for (const p of posts()) for (const f of p.meta.facts || []) urlMatches.set(f.source_url, [...(urlMatches.get(f.source_url) || []), ...f.match]);
const pageReadable = (text, url) => !looksBlocked(text) && (urlMatches.get(url) || []).some((m) => contains(text, m));

async function verify(f, exam) {
  if (!domainAllowed(f.source_url, SRC[exam] || [])) return { ok: false, reason: 'not an official domain' };
  try {
    let text = await pageText(f.source_url);
    let missing = f.match.filter((m) => !contains(text, m));
    if (missing.length && !pageReadable(text, f.source_url)) {
      // Try once more the way a browser asks for the page.
      try { const t2 = await pageTextCurl(f.source_url); if (pageReadable(t2, f.source_url)) { text = t2; missing = f.match.filter((m) => !contains(text, m)); } } catch { /* keep the first answer */ }
    }
    if (!missing.length) return { ok: true };
    if (!pageReadable(text, f.source_url)) return { ok: false, unreachable: true, reason: "the page didn't load as a person would see it (bot wall or empty page; none of its values were found)" };
    return { ok: false, reason: `not found on the page: ${missing.map((m) => `"${m}"`).join(', ')}` };
  } catch (e) {
    return { ok: false, unreachable: true, reason: `could not open the page (${e.message})` };
  }
}

// Daily runs: how many runs in a row each value's page couldn't be read. A value is marked "rechecking"
// after MISS_LIMIT such runs (about three days), so a site that blocks robots for a day doesn't blank it.
const MISS_LIMIT = 3;
const missFile = join(ROOT, 'data/state/source-misses.json');
const misses = (() => { try { return JSON.parse(readFileSync(missFile, 'utf8')); } catch { return {}; } })();

const report = { date: TODAY, checked: 0, passed: 0, failed: [], unreachable: [], updated: [] };
const verified = readVerified();
const record = (f) => { if (RECORD) verified[fingerprint(f)] = TODAY; };
let fail = false;

for (const e of exams()) {
  const file = `data/facts/${e.slug}.json`;
  if (!ALL && !changed.has(file)) continue;
  const data = facts(e.slug);
  let dirty = false;
  for (const f of data.facts) {
    report.checked++;
    const r = await verify(f, e.slug);
    if (r.ok) {
      report.passed++;
      record(f);
      delete misses[f.id];
      if (UPDATE && (f.checked_at !== TODAY || f.status !== 'verified')) {
        if (f.status === 'rechecking') report.updated.push(`${f.id}: matches again, back to verified`);
        f.checked_at = TODAY; f.status = 'verified'; dirty = true;
      }
    } else if (r.unreachable) {
      if (!ALL) { report.unreachable.push(`${file} ${f.id}: ${r.reason}`); fail = true; continue; } // a new or changed value we can't verify never goes live
      const n = (misses[f.id] || 0) + (UPDATE ? 1 : 0);
      if (UPDATE) misses[f.id] = n;
      if (n >= MISS_LIMIT) {
        report.failed.push(`${file} ${f.id} (${f.label}: ${f.value}): ${r.reason}, ${n} runs in a row [${f.source_url}]`);
        if (UPDATE && f.status !== 'rechecking') { f.status = 'rechecking'; dirty = true; report.updated.push(`${f.id}: marked being re-checked after ${n} unreadable runs`); }
      } else {
        report.unreachable.push(`${file} ${f.id}: ${r.reason} (run ${n} of ${MISS_LIMIT} before it is marked) [${f.source_url}]`);
      }
    } else {
      delete misses[f.id];
      report.failed.push(`${file} ${f.id} (${f.label}: ${f.value}): ${r.reason} [${f.source_url}]`);
      if (UPDATE && f.status !== 'rechecking') { f.status = 'rechecking'; dirty = true; report.updated.push(`${f.id}: marked being re-checked`); }
      if (!ALL) fail = true;
    }
  }
  if (dirty && UPDATE) writeFileSync(join(ROOT, file), JSON.stringify(data, null, 1) + '\n');
}

for (const p of posts()) {
  const rel = p.path.replace(ROOT, '');
  if (!ALL && !changed.has(rel)) continue;
  for (const f of p.meta.facts || []) {
    report.checked++;
    const r = await verify(f, p.meta.exam);
    if (r.ok) { report.passed++; record(f); }
    else if (r.unreachable) { report.unreachable.push(`${rel} "${f.label}": ${r.reason}`); if (!ALL) fail = true; }
    else { report.failed.push(`${rel} "${f.label}: ${f.value}": ${r.reason} [${f.source_url}]`); if (!ALL) fail = true; }
  }
}

if (RECORD) {
  mkdirSync(join(ROOT, 'data/state'), { recursive: true });
  writeFileSync(join(ROOT, 'data/state/verified.json'), JSON.stringify(Object.fromEntries(Object.entries(verified).sort()), null, 1) + '\n');
}
if (UPDATE) {
  mkdirSync(join(ROOT, 'data/state'), { recursive: true });
  writeFileSync(join(ROOT, 'data/state/source-check.json'), JSON.stringify(report, null, 1) + '\n');
  writeFileSync(missFile, JSON.stringify(Object.fromEntries(Object.entries(misses).sort()), null, 1) + '\n');
}
console.log(`source check: ${report.passed}/${report.checked} values found on their official pages`);
for (const x of report.failed) console.log(`FAIL  ${x}`);
for (const x of report.unreachable) console.log(`${ALL ? 'warn' : 'FAIL'}  ${x}`);
for (const x of report.updated) console.log(`update  ${x}`);
if (fail) { console.log('\nA new or changed date, deadline or fee could not be confirmed on its official page, so this change cannot go live.'); process.exit(1); }
