// Builds the static site into dist/. Run: node build/build.mjs
// Cloudflare Pages runs this on every push to main (build command: node build/build.mjs, output: dist).
import { mkdirSync, writeFileSync, copyFileSync, readdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { ROOT, exams, site, facts, booking, qotdPool, qotdFor, posts, esc, md, todayET, dayNumber, isoFromDay, prettyDate, fingerprint, readVerified } from './lib.mjs';

const S = site();
const EX = exams();
const TODAY = process.env.BUILD_DATE || todayET();
const BASE = S.live ? S.siteUrl : S.previewUrl;
const OUT = join(ROOT, 'dist');
const GROUP_TITLES = {
  dates: (e) => `${e.name} test dates, deadlines and score release`,
  fees: (e) => `${e.name} fees`,
  format: (e) => `${e.name} format and timing`,
  scores: (e) => `${e.name} scores and retakes`,
};
const GROUP_SHORT = { dates: 'Dates and deadlines', fees: 'Fees', format: 'Format and timing', scores: 'Scores and retakes' };
const GROUP_ORDER = ['dates', 'fees', 'format', 'scores'];
const urls = []; // for the sitemap
// Only values the source check confirmed on their official page are shown. Anything not confirmed yet
// (a new post, a changed fact) stays hidden until the checks workflow records it, then the next build shows it.
const VERIFIED = readVerified();
const confirmed = (f) => Boolean(VERIFIED[fingerprint(f)]);
const held = [];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

function write(path, html, { sitemap = true } = {}) {
  const file = join(OUT, path.endsWith('/') ? `${path}index.html` : path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (sitemap && path.endsWith('/')) urls.push(path);
}
const examBy = Object.fromEntries(EX.map((e) => [e.slug, e]));
const go = (exam, from, to = 'web') => `/go/${exam}?to=${to}&from=${encodeURIComponent(from)}`;
const fmtChecked = (iso) => `Checked ${prettyDate(iso)}`;

function layout({ title, description, path, body, exam, jsonld = [], kind }) {
  const e = exam && examBy[exam];
  const canonical = `${BASE}${path}`;
  const nav = EX.map((x) => `<a href="/${x.slug}/" style="--c:var(--${x.slug})"${e && e.slug === x.slug ? ' aria-current="page"' : ''}><span class="dot"></span>${x.name}</a>`).join('');
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'StudiUp', url: 'https://studiup.app/', logo: "https://studiup.app/icon-512.png" },
    ...jsonld,
  ];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
${S.live ? '' : '<meta name="robots" content="noindex, nofollow">'}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:type" content="${kind === 'news' ? 'article' : 'website'}">
<meta property="og:site_name" content="StudiUp Guide">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0f0f12" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
${e ? `<link rel="alternate" type="application/rss+xml" title="${e.name} news" href="/${e.slug}/rss.xml">` : ''}
<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld).replace(/</g, '\\u003c')}</script>
</head>
<body data-kind="${kind || ''}"${e ? ` style="--c:var(--${e.slug})"` : ''}>
<a class="skip" href="#main">Skip to content</a>
${S.live ? '' : '<div class="preview-bar">Preview for review. Not public yet.</div>'}
<header class="nav"><div class="nav-pill">
<a class="brand" href="/" aria-label="StudiUp Guide home">${logo()}<span class="wordmark">stud<span class="idot">ı</span>up</span><span class="brand-tag">Guide</span></a>
<div class="nav-right"><nav class="nav-links" aria-label="Exams">${nav}</nav><a class="btn small" href="/go/home?from=nav${e ? `-${e.slug}` : ''}">Open StudiUp</a></div>
</div></header>
<nav class="exam-strip" aria-label="Exams">${nav.replaceAll('<a href', '<a class="chip" href')}</nav>
<main id="main">
${body}
</main>
<footer class="wrap"><div class="foot">
<div class="foot-row"><a class="brand" href="/" aria-label="StudiUp Guide home">${logo()}<span class="wordmark">stud<span class="idot">ı</span>up</span></a>
<nav class="foot-links" aria-label="Footer"><a href="/about/">How we check facts</a><a href="https://studiup.app/">StudiUp apps</a>${EX.map((x) => `<a href="/${x.slug}/rss.xml">${x.name} RSS</a>`).join('')}<a href="mailto:hello@studiup.app?subject=Guide%20correction">Report a correction</a></nav></div>
<p class="fine">StudiUp is not affiliated with or endorsed by LSAC, AAMC, ETS, GMAC, NCSBN or the American Dental Association. LSAT, MCAT, GRE, GMAT, NCLEX and DAT are trademarks of their respective owners. Dates, deadlines and fees come from the official sites linked on each page; check them there before you register.</p>
<p class="fine">&copy; ${TODAY.slice(0, 4)} StudiUp LLC</p>
</div></footer>
<script src="/app.js" defer></script>
</body>
</html>`;
}

function logo() {
  // Same mark as studiup.app: open book plus the six-colour dot.
  return `<svg viewBox="0 0 64 64" width="32" height="32" aria-hidden="true" style="color:var(--ink)"><path d="M9 30v18c9-4 17-2 23 5c6-7 14-9 23-5V30c-9-4-17-2-23 5c-6-7-14-9-23-5z" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 15L32.00 7.50A7.5 7.5 0 0 1 38.50 11.25Z" fill="#4C51BF"/><path d="M32 15L38.50 11.25A7.5 7.5 0 0 1 38.50 18.75Z" fill="#C8352E"/><path d="M32 15L38.50 18.75A7.5 7.5 0 0 1 32.00 22.50Z" fill="#0B7580"/><path d="M32 15L32.00 22.50A7.5 7.5 0 0 1 25.50 18.75Z" fill="#9C5700"/><path d="M32 15L25.50 18.75A7.5 7.5 0 0 1 25.50 11.25Z" fill="#8B3FD9"/><path d="M32 15L25.50 11.25A7.5 7.5 0 0 1 32.00 7.50Z" fill="#237A35"/><circle cx="32" cy="15" r="7.5" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>`;
}

// ----- facts helpers
function factRows(exam) {
  const f = facts(exam);
  const rows = f.facts.map((r) => {
    if (r.status === 'rechecking' || confirmed(r)) return r;
    held.push(`${exam} ${r.id}`);
    return { ...r, status: 'rechecking' };
  });
  return { notes: f.notes || {}, rows };
}
function sourceLine(row, e) {
  if (row.status === 'rechecking') return `<span class="src"><span class="badge warn">Being re-checked</span> <a href="${esc(row.source_url)}" rel="noopener">See ${esc(e.body)}</a></span>`;
  return `<span class="src"><span class="badge">${fmtChecked(row.checked_at)}</span> Source: <a href="${esc(row.source_url)}" rel="noopener">${esc(row.source_name)}</a></span>`;
}
const valueOf = (row, e) => (row.status === 'rechecking' ? `<span class="rechecking">Being re-checked. See ${esc(e.body)}.</span>` : esc(row.value));
function upcoming(exam, n = 3) {
  return factRows(exam).rows.filter((r) => r.date && r.date >= TODAY && r.status !== 'rechecking').sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, n);
}
const kindWord = { test: 'Test date', deadline: 'Deadline', scores: 'Scores out' };
function groupsOf(exam) {
  const rows = factRows(exam).rows;
  return GROUP_ORDER.filter((g) => rows.some((r) => r.group === g));
}

// ----- question of the day
function qotdSchedule(exam, days = 30) {
  const pool = qotdPool(exam).items || [];
  const out = [];
  for (let i = 0; i < days; i++) {
    const iso = isoFromDay(dayNumber(TODAY) - i);
    if (iso < (S.qotdStart || '2026-12-05')) break; // no archive entries from before the first day
    const q = qotdFor(exam, pool, iso);
    if (q) out.push({ iso, q });
  }
  return out;
}
function questionCard(e, q, iso, path) {
  return `<div class="qcard" data-qotd data-answer="${esc(q.answer)}" data-exam="${e.name}" data-url="${BASE}${path}">
<div class="qmeta"><span class="tag" style="color:var(--c)"><span class="dot"></span>${e.name}</span><span>${esc(q.section)}${q.topic ? ` · ${esc(q.topic)}` : ''}</span><span>${prettyDate(iso)}</span></div>
<p class="qstem">${esc(q.stem)}</p>
<ul class="choices">${q.choices.map((c) => `<li><button class="choice" type="button" data-id="${esc(c.id)}" aria-pressed="false"><span class="letter">${esc(c.id)}</span><span>${esc(c.text)}</span></button></li>`).join('')}</ul>
<div class="reveal" hidden tabindex="-1">
<p class="result" aria-live="polite"></p>
<p>${esc(q.explanation)}</p>
<div class="row"><a class="btn exam" href="${go(e.slug, `qotd-${q.id}`)}">Get 5 more in ${esc(e.app)}</a><button class="btn line" type="button" data-share>Share this question</button></div>
</div>
</div>
<p class="muted" style="font-size:14px;margin-top:12px">An original practice question written for StudiUp. Not an official ${e.name} question.</p>`;
}

// ----- pages
const allPosts = posts().filter((p) => {
  if (p.meta.date > TODAY) return false;
  const ok = (p.meta.facts || []).every(confirmed);
  if (!ok) held.push(`post ${p.meta.slug} (waiting for the source check)`);
  return ok;
});

function homePage() {
  const cards = EX.map((e) => {
    const nx = upcoming(e.slug, 1)[0];
    return `<a class="card exam-card" href="/${e.slug}/" style="--c:var(--${e.slug})">
<span class="tag"><span class="dot"></span>${e.name}</span>
<h3>${esc(e.full)}</h3>
${nx ? `<div class="next"><b>Next: ${nx.group === 'dates' ? `${kindWord[nx.kind] || esc(nx.label)}${nx.admin && !/,/.test(nx.admin) ? ` · ${esc(nx.admin)}` : ''}` : esc(nx.label)}</b>${esc(nx.value)}</div>` : `<div class="next"><b>Guides</b>${groupsOf(e.slug).map((g) => GROUP_SHORT[g]).join(', ') || 'Coming soon'}</div>`}
<span class="go">Open ${e.name} guide →</span></a>`;
  }).join('');
  const qs = EX.map((e) => {
    const q = qotdSchedule(e.slug, 1)[0];
    if (!q) return '';
    return `<a class="card" href="/${e.slug}/question-of-the-day/" style="--c:var(--${e.slug})"><span class="tag"><span class="dot"></span>${e.name} · Today</span><p style="margin:8px 0 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(q.q.stem)}</p><span class="go">Try it →</span></a>`;
  }).join('');
  const news = allPosts.slice(0, 6);
  const body = `<section class="hero"><div class="wrap">
<span class="eyebrow">Exam news and guides</span>
<h1 class="big">Dates, fees and changes, <span class="hl serif">checked</span> against the official sites.</h1>
<p class="lede">For the LSAT, MCAT, GRE, GMAT, NCLEX and DAT. Every date, deadline and fee links to the page it came from, with the day we checked it. ${SHOW_BOOK ? 'Plus how to book each test, and one free practice question a day.' : 'Plus one free practice question a day for each exam.'}</p>
</div></section>
<section><div class="wrap"><div class="grid">${cards}</div></div></section>
${qs ? `<section><div class="wrap"><h2>Today's questions</h2><p class="muted">One original practice question per exam, new every day at midnight Eastern.</p><div class="grid">${qs}</div></div></section>` : ''}
${news.length ? `<section><div class="wrap"><h2>Latest news</h2><ul class="list">${news.map((p) => newsItem(p)).join('')}</ul></div></section>` : ''}`;
  write('/', layout({ title: 'StudiUp Guide: LSAT, MCAT, GRE, GMAT, NCLEX and DAT dates, fees and news', description: 'Test dates, deadlines, fees and exam changes for the LSAT, MCAT, GRE, GMAT, NCLEX and DAT, each linked to the official source, plus a free practice question every day.', path: '/', body, kind: 'home', jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'StudiUp Guide', url: `${BASE}/` }] }));
}

function newsItem(p) {
  const e = examBy[p.meta.exam];
  return `<li style="--c:var(--${e.slug})"><span class="tag" style="color:var(--c);font-weight:800;font-size:13px"><span class="dot" style="display:inline-block"></span> ${e.name}</span> <a href="/${e.slug}/news/${p.meta.slug}/">${esc(p.meta.title)}</a> <span class="muted">· ${prettyDate(p.meta.date)}</span></li>`;
}

function hubPage(e) {
  const nx = upcoming(e.slug, 3);
  const groups = groupsOf(e.slug);
  const q = qotdSchedule(e.slug, 1)[0];
  const news = allPosts.filter((p) => p.meta.exam === e.slug);
  const body = `<section class="band hero" style="--c:var(--${e.slug})"><div class="wrap">
<div class="crumbs"><a href="/">Guide</a> / ${e.name}</div>
<span class="eyebrow">${esc(e.full)}</span>
<h1>${e.name} news, dates and guides</h1>
<p class="lede">Everything here links to ${esc(e.body)}, the organization that runs the ${e.name}, with the day we last checked it.</p>
${bookingOn(e.slug) ? `<div class="row" style="margin-top:18px"><a class="btn exam" href="/${e.slug}/book/">Book your ${e.name}</a></div>` : ''}
</div></section>
${nx.length ? `<section><div class="wrap"><h2>Coming up</h2><div class="grid">${nx.map((r) => `<div class="card" style="--c:var(--${e.slug})"><span class="tag"><span class="dot"></span>${r.group === 'dates' ? kindWord[r.kind] || esc(r.label) : 'Change'}</span><h3 style="margin-top:8px">${esc(r.value)}</h3><p class="muted" style="margin:0">${esc(r.label)}${r.admin ? ` · ${esc(r.admin)}` : ''}${r.note ? ` · ${esc(r.note)}` : ''}</p>${sourceLine(r, e)}</div>`).join('')}</div></div></section>` : ''}
${groups.length ? `<section><div class="wrap"><h2>Guides</h2><div class="grid">${groups.map((g) => `<a class="card" href="/${e.slug}/guides/${g}/" style="--c:var(--${e.slug})"><span class="tag"><span class="dot"></span>Guide</span><h3 style="margin-top:8px">${GROUP_SHORT[g]}</h3><p class="muted" style="margin:0">Updates itself when ${esc(e.body)} changes it.</p></a>`).join('')}</div></div></section>` : ''}
${q ? `<section><div class="wrap"><h2>Today's ${e.name} question</h2><a class="card" href="/${e.slug}/question-of-the-day/" style="--c:var(--${e.slug})"><p style="margin:0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(q.q.stem)}</p><span class="go">Answer it →</span></a></div></section>` : ''}
<section><div class="wrap"><h2>${e.name} news</h2>${news.length ? `<ul class="list">${news.map((p) => newsItem(p)).join('')}</ul>` : `<p class="muted">No ${e.name} news yet. When ${esc(e.body)} announces a change, it shows up here.</p>`}</div></section>
<section><div class="wrap">${cta(e, 'hub')}</div></section>`;
  write(`/${e.slug}/`, layout({ title: `${e.name} news, test dates, fees and guides | StudiUp Guide`, description: `${e.name} test dates, deadlines, fees and format, each linked to ${e.body}, plus ${e.name} news and a free practice question every day.`, path: `/${e.slug}/`, body, exam: e.slug, kind: 'hub', jsonld: [crumbs([['Guide', '/'], [e.name, `/${e.slug}/`]])] }));
}

// ----- book your test: the official steps and links, checked dates and fees, and a planner that runs on the reader's device
// New page kind: shown on branch previews and local builds, and on the live site once Yash adds "book" to approvedKinds.
const SHOW_BOOK = S.approvedKinds.includes('book') || !S.live || (process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH !== 'main') || (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF_NAME !== 'main') || (!process.env.CF_PAGES && !process.env.GITHUB_ACTIONS);
const bookingOn = (slug) => SHOW_BOOK && booking(slug);
function bookPage(e) {
  const b = bookingOn(e.slug);
  if (!b) return;
  const { rows } = factRows(e.slug);
  const ok = rows.filter((r) => r.status !== 'rechecking');
  const keyFees = ok.filter((r) => r.group === 'fees');
  let admins = [];
  if (b.dateMode === 'admin') {
    const names = [...new Set(ok.filter((r) => r.group === 'dates').map((r) => r.admin))];
    admins = names.map((a) => {
      const pick = (k) => ok.find((r) => r.admin === a && r.kind === k);
      const t = pick('test'), d = pick('deadline'), sc = pick('scores');
      return t && { admin: a, test: t.date, testLabel: t.value, deadline: d && d.date, deadlineLabel: d && d.value, scores: sc && sc.date, scoresLabel: sc && sc.value };
    }).filter((x) => x && x.test >= TODAY).sort((x, y) => (x.test < y.test ? -1 : 1));
  }
  const open = admins.filter((a) => !a.deadline || a.deadline >= TODAY);
  const src = (r) => `<span class="src"><span class="badge">${fmtChecked(r.checked_at)}</span> Source: <a href="${esc(r.source_url)}" rel="noopener">${esc(r.source_name)}</a></span>`;
  const datesBox = b.dateMode === 'admin' ? (open.length ? `<div class="table-wrap"><table class="facts"><thead><tr><th scope="col">Test date</th><th scope="col">${esc(b.deadlineLabel)}</th><th scope="col">Scores</th></tr></thead><tbody>${open.slice(0, 6).map((a) => `<tr><th scope="row">${esc(a.testLabel)}</th><td>${a.deadline ? esc(a.deadlineLabel) : '<span class="muted">-</span>'}</td><td>${a.scores ? esc(a.scoresLabel) : '<span class="muted">-</span>'}</td></tr>`).join('')}</tbody></table></div>${src(ok.find((r) => r.group === 'dates'))}<p class="muted" style="font-size:15px">All dates: <a href="/${e.slug}/guides/dates/">${e.name} dates and deadlines</a>.</p>` : `<p class="note">No open ${e.name} dates confirmed right now. See <a href="${esc(e.bodyUrl)}" rel="noopener">${esc(e.body)}</a>.</p>`) : `<p class="note">The ${e.name} runs year-round. You pick any open date when you book.</p>`;
  const feesBox = keyFees.length ? `<dl class="kv">${keyFees.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}${r.note ? ` <span class="muted">(${esc(r.note)})</span>` : ''}<br>${src(r)}</dd></div>`).join('')}</dl>` : `<p class="note">We haven't confirmed the ${e.name} fee on an official page yet. See the current fee on <a href="${esc((b.links.find((l) => /fee/i.test(l.label)) || b.primary).url)}" rel="noopener">${esc(e.body)}</a>.</p>`;
  const plannerData = { exam: e.name, mode: b.dateMode, deadlineLabel: b.deadlineLabel || '', admins: open, book: b.book.url, today: TODAY };
  const planner = `<div class="planner card" data-planner style="--c:var(--${e.slug})">
<span class="tag"><span class="dot"></span>Test day planner</span>
<h3>Plan your ${e.name} date</h3>
${b.dateMode === 'admin' && open.length ? `<label class="field"><span>Which test date?</span><select data-pick>${open.map((a, i) => `<option value="${i}">${esc(a.testLabel)}</option>`).join('')}</select></label>` : `<label class="field"><span>Your test date (or the one you're aiming for)</span><input type="date" data-date min="${TODAY}"></label>`}
<div class="plan-out" data-out aria-live="polite"></div>
<div class="row"><button class="btn small exam" type="button" data-ics disabled>Add reminders to my calendar</button><a class="btn small line" href="${esc(b.book.url)}" rel="noopener">${esc(b.book.label)}</a></div>
<p class="muted" style="font-size:13.5px;margin:0">The calendar file is made on your device. Nothing you pick here is sent to us.</p>
<script type="application/json" data-plan>${JSON.stringify(plannerData).replace(/</g, '\\u003c')}</script>
</div>`;
  const body = `<section class="band hero" style="--c:var(--${e.slug})"><div class="wrap">
<div class="crumbs"><a href="/">Guide</a> / <a href="/${e.slug}/">${e.name}</a> / Book your test</div>
<span class="eyebrow">Book your test</span>
<h1>How to book the ${e.name}</h1>
<p class="lede">${esc(b.intro)} We link you straight to ${esc(e.body)}'s own pages to book. StudiUp never takes your login or payment.</p>
<div class="row" style="margin-top:18px"><a class="btn exam" href="${esc(b.primary.url)}" rel="noopener">${esc(b.primary.label)}</a></div>
</div></section>
<section><div class="wrap book-grid">
<div>
<h2>Step by step</h2>
<ol class="steps">${b.steps.map((st) => `<li><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p>${st.link ? `<a class="go" href="${esc(st.link.url)}" rel="noopener">${esc(st.link.label)} →</a>` : ''}</li>`).join('')}</ol>
<p class="muted" style="font-size:14px"><span class="badge">${fmtChecked(b.source.checked_at)}</span> Steps from <a href="${esc(b.source.url)}" rel="noopener">${esc(b.source.name)}</a>. If anything here differs from ${esc(e.body)}'s page, theirs is right.</p>
</div>
<aside class="book-side">
${planner}
<div class="card"><span class="tag"><span class="dot"></span>Have these ready</span><ul class="ticks">${b.ready.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted" style="font-size:15px;margin:0">Where you test: ${esc(b.where)}</p></div>
</aside>
</div></section>
<section><div class="wrap"><h2>${b.dateMode === 'admin' ? 'Open test dates' : 'When you can test'}</h2>${datesBox}</div></section>
<section><div class="wrap"><h2>Fees</h2>${feesBox}</div></section>
<section><div class="wrap"><h2>Official links</h2><div class="grid">${[b.primary, b.book, ...b.links].filter((l, i, a) => a.findIndex((x) => x.url === l.url) === i).map((l) => `<a class="card link-card" href="${esc(l.url)}" rel="noopener" style="--c:var(--${e.slug})"><span class="tag"><span class="dot"></span>${esc(new URL(l.url).hostname.replace(/^www\./, ''))}</span><h3>${esc(l.label)}</h3><span class="go">Open →</span></a>`).join('')}</div></div></section>
<section><div class="wrap">${cta(e, 'book')}</div></section>`;
  const path = `/${e.slug}/book/`;
  const howto = { '@context': 'https://schema.org', '@type': 'HowTo', name: `How to book the ${e.name}`, step: b.steps.map((st, i) => ({ '@type': 'HowToStep', position: i + 1, name: st.title, text: st.text, ...(st.link ? { url: st.link.url } : {}) })) };
  write(path, layout({ title: `How to book the ${e.name}: steps, official links and dates | StudiUp Guide`, description: `Step-by-step ${e.name} registration and scheduling with ${e.body}, the official links to book, open dates, fees and a test day planner.`, path, body, exam: e.slug, kind: 'book', jsonld: [howto, crumbs([['Guide', '/'], [e.name, `/${e.slug}/`], ['Book your test', path]])] }));
}

function cta(e, from) {
  return `<div class="cta"><span class="eyebrow">${esc(e.app)}</span><h2 style="margin:0">Practice the ${e.name} five minutes at a time.</h2><p class="lede">Bite-size lessons, every answer explained, and the questions you miss come back later. Your first week is free.</p><div class="row"><a class="btn" href="${go(e.slug, from)}">Open ${esc(e.app)}</a><a class="btn line" href="${go(e.slug, from, 'play')}">Get it on Google Play</a></div></div>`;
}
function crumbs(items) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${BASE}${p}` })) };
}

function guidePage(e, g) {
  const { notes, rows } = factRows(e.slug);
  const mine = rows.filter((r) => r.group === g);
  let table;
  if (g === 'dates') {
    const admins = [...new Set(mine.map((r) => r.admin))];
    table = `<div class="table-wrap"><table class="facts"><thead><tr><th scope="col">${e.slug === 'mcat' ? 'Test date' : 'Administration'}</th>${['test', 'deadline', 'scores'].filter((k) => mine.some((r) => r.kind === k)).filter((k) => !(e.slug === 'mcat' && k === 'test')).map((k) => `<th scope="col">${k === 'test' ? 'Test dates' : k === 'deadline' ? (e.slug === 'mcat' ? 'Last day to schedule, reschedule or cancel' : 'Registration deadline') : 'Score release'}</th>`).join('')}</tr></thead><tbody>${admins.map((a) => {
      const r = (k) => mine.find((x) => x.admin === a && x.kind === k);
      const last = mine.filter((x) => x.admin === a).map((x) => x.date).sort().pop();
      const cells = ['test', 'deadline', 'scores'].filter((k) => mine.some((x) => x.kind === k)).filter((k) => !(e.slug === 'mcat' && k === 'test'));
      const t = r('test');
      return `<tr${last < TODAY ? ' class="past"' : ''}><th scope="row">${esc(a)}${t && t.note ? `<br><span class="muted" style="font-weight:400;font-size:14px">${esc(t.note)}</span>` : ''}</th>${cells.map((k) => { const x = r(k); return `<td>${x ? `${valueOf(x, e)}` : '<span class="muted">-</span>'}</td>`; }).join('')}</tr>`;
    }).join('')}</tbody></table></div>
<p class="src"><span class="badge">${fmtChecked(mine.map((r) => r.checked_at).sort()[0])}</span> Source: <a href="${esc(mine[0].source_url)}" rel="noopener">${esc(mine[0].source_name)}</a></p>`;
  } else {
    table = `<dl class="kv">${mine.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${valueOf(r, e)}${r.note ? ` <span class="muted">(${esc(r.note)})</span>` : ''}<br>${sourceLine(r, e)}</dd></div>`).join('')}</dl>`;
  }
  const others = groupsOf(e.slug).filter((x) => x !== g);
  const title = GROUP_TITLES[g](e);
  const body = `<section class="band hero" style="--c:var(--${e.slug})"><div class="wrap">
<div class="crumbs"><a href="/">Guide</a> / <a href="/${e.slug}/">${e.name}</a> / ${GROUP_SHORT[g]}</div>
<span class="eyebrow">Self-updating guide</span>
<h1>${esc(title)}</h1>
<p class="lede">Taken from ${esc(e.body)} and re-checked against it every day. If ${esc(e.body)} changes something, this page changes too.</p>
</div></section>
<section><div class="wrap">
${table}
${notes[g] ? `<p class="note">${esc(notes[g])}</p>` : ''}
<p class="muted" style="font-size:15px">Always confirm on the <a href="${esc(e.bodyUrl)}" rel="noopener">${esc(e.body)} site</a> before you register or pay. Spot something out of date? <a href="mailto:hello@studiup.app?subject=${encodeURIComponent(`${e.name} ${GROUP_SHORT[g]} correction`)}">Tell us</a>.</p>
${others.length ? `<h2 style="margin-top:32px">More ${e.name} guides</h2><div class="row">${others.map((x) => `<a class="btn line" href="/${e.slug}/guides/${x}/">${GROUP_SHORT[x]}</a>`).join('')}</div>` : ''}
</div></section>
<section><div class="wrap">${cta(e, `guide-${g}`)}</div></section>`;
  write(`/${e.slug}/guides/${g}/`, layout({ title: `${title} | StudiUp Guide`, description: `${title}, taken from ${e.body} and re-checked daily, with a link to the official page for every value.`, path: `/${e.slug}/guides/${g}/`, body, exam: e.slug, kind: 'guide', jsonld: [crumbs([['Guide', '/'], [e.name, `/${e.slug}/`], [GROUP_SHORT[g], `/${e.slug}/guides/${g}/`]]), { '@context': 'https://schema.org', '@type': 'Article', headline: title, dateModified: mine.map((r) => r.checked_at).sort().pop(), author: { '@type': 'Organization', name: 'StudiUp editors' }, publisher: { '@type': 'Organization', name: 'StudiUp' }, citation: [...new Set(mine.map((r) => r.source_url))] }] }));
}

function qotdPages(e) {
  const sched = qotdSchedule(e.slug, 30);
  if (!sched.length) return;
  const [today, ...past] = sched;
  const path = `/${e.slug}/question-of-the-day/`;
  const archive = past.length ? `<h2 style="margin-top:36px">Earlier questions</h2><ul class="list">${past.map(({ iso, q }) => `<li><a href="/${e.slug}/questions/${q.id.toLowerCase()}/">${prettyDate(iso)}: ${esc(q.topic || q.section)}</a></li>`).join('')}</ul>` : '';
  const body = `<section class="hero" style="--c:var(--${e.slug})"><div class="wrap" style="max-width:780px">
<div class="crumbs"><a href="/">Guide</a> / <a href="/${e.slug}/">${e.name}</a> / Question of the day</div>
<span class="eyebrow"><span class="dot" style="background:var(--c)"></span>${e.name} question of the day</span>
<h1 style="font-size:clamp(28px,4vw,40px)">One question. About a minute.</h1>
${questionCard(e, today.q, today.iso, path)}
${archive}
</div></section>`;
  write(path, layout({ title: `${e.name} question of the day | StudiUp Guide`, description: `A free, original ${e.name} practice question every day, with the answer explained.`, path, body, exam: e.slug, kind: 'qotd', jsonld: [quizLd(e, today.q, path)] }));
  for (const { iso, q } of sched) {
    const p = `/${e.slug}/questions/${q.id.toLowerCase()}/`;
    const b = `<section class="hero" style="--c:var(--${e.slug})"><div class="wrap" style="max-width:780px">
<div class="crumbs"><a href="/">Guide</a> / <a href="/${e.slug}/">${e.name}</a> / <a href="${path}">Question of the day</a> / ${prettyDate(iso)}</div>
<h1 style="font-size:clamp(26px,3.6vw,36px)">${e.name} practice question: ${esc(q.topic || q.section)}</h1>
${questionCard(e, q, iso, p)}
<p style="margin-top:20px"><a href="${path}">Today's question →</a></p>
</div></section>`;
    write(p, layout({ title: `${e.name} practice question: ${q.topic || q.section} | StudiUp Guide`, description: `An original ${e.name} ${q.section} practice question with the answer explained.`, path: p, body: b, exam: e.slug, kind: 'qotd', jsonld: [quizLd(e, q, p)] }));
  }
}
function quizLd(e, q, path) {
  return { '@context': 'https://schema.org', '@type': 'Quiz', name: `${e.name} practice question`, url: `${BASE}${path}`, educationalLevel: 'graduate admissions', about: { '@type': 'Thing', name: e.full }, hasPart: [{ '@type': 'Question', name: q.stem.slice(0, 110), eduQuestionType: 'Multiple choice' }] };
}

function newsPages() {
  for (const p of allPosts) {
    const e = examBy[p.meta.exam];
    const path = `/${e.slug}/news/${p.meta.slug}/`;
    const factsUsed = (p.meta.facts || []).map((f) => `<li>${esc(f.label)}: <strong>${esc(f.value)}</strong> <span class="src"><span class="badge">${fmtChecked(f.checked_at)}</span> <a href="${esc(f.source_url)}" rel="noopener">${esc(f.source_name || e.body)}</a></span></li>`).join('');
    const body = `<section class="hero"><div class="wrap post" style="--c:var(--${e.slug})">
<div class="crumbs"><a href="/">Guide</a> / <a href="/${e.slug}/">${e.name}</a> / News</div>
<span class="eyebrow"><span class="dot" style="background:var(--c)"></span>${e.name} news · ${prettyDate(p.meta.date)}</span>
<h1 style="font-size:clamp(30px,4.4vw,46px)">${esc(p.meta.title)}</h1>
<p class="lede">${esc(p.meta.summary)}</p>
${md(p.body)}
${factsUsed ? `<h2 style="font-size:22px;margin-top:28px">Checked facts</h2><ul class="list">${factsUsed}</ul>` : ''}
<h2 style="font-size:22px;margin-top:28px">Sources</h2>
<ul>${p.meta.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul>
<p class="muted" style="font-size:15px">Written by StudiUp editors with AI tools and checked against the sources above. <a href="/about/">How we check</a>.</p>
</div></section>
<section><div class="wrap">${cta(e, `news-${p.meta.slug}`)}</div></section>`;
    write(path, layout({ title: `${p.meta.title} | StudiUp Guide`, description: p.meta.summary, path, body, exam: e.slug, kind: 'news', jsonld: [crumbs([['Guide', '/'], [e.name, `/${e.slug}/`], ['News', path]]), { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: p.meta.title, description: p.meta.summary, datePublished: p.meta.date, dateModified: p.meta.updated || p.meta.date, author: { '@type': 'Organization', name: 'StudiUp editors' }, publisher: { '@type': 'Organization', name: 'StudiUp' }, citation: p.meta.sources.map((s) => s.url) }] }));
  }
}

function aboutPage() {
  const src = readFileSync(join(ROOT, 'content/pages/about.md'), 'utf8');
  const body = `<section class="hero"><div class="wrap post"><div class="crumbs"><a href="/">Guide</a> / How we check facts</div>${md(src)}</div></section>`;
  write('/about/', layout({ title: 'How we check facts | StudiUp Guide', description: 'How StudiUp Guide pages are written and how every date, deadline and fee is checked against the official exam sites.', path: '/about/', body, kind: 'about' }));
}

function feeds() {
  for (const e of EX) {
    const items = allPosts.filter((p) => p.meta.exam === e.slug).slice(0, 20);
    const x = (s) => esc(s);
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${e.name} news | StudiUp Guide</title><link>${BASE}/${e.slug}/</link><description>${e.name} news and changes, checked against ${e.body}.</description>
${items.map((p) => `<item><title>${x(p.meta.title)}</title><link>${BASE}/${e.slug}/news/${p.meta.slug}/</link><guid>${BASE}/${e.slug}/news/${p.meta.slug}/</guid><pubDate>${new Date(`${p.meta.date}T12:00:00Z`).toUTCString()}</pubDate><description>${x(p.meta.summary)}</description></item>`).join('\n')}
</channel></rss>`;
    write(`/${e.slug}/rss.xml`, rss, { sitemap: false });
  }
  write('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...new Set(urls)].map((u) => `<url><loc>${BASE}${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`, { sitemap: false });
  write('/robots.txt', S.live ? `User-agent: *\nAllow: /\nDisallow: /go/\nSitemap: ${BASE}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n', { sitemap: false });
  write('/llms.txt', `# StudiUp Guide\n\n> Exam news, dates, deadlines, fees and format for the LSAT, MCAT, GRE, GMAT, NCLEX and DAT. Every date, deadline and fee is checked against and linked to the official source (LSAC, AAMC, ETS, GMAC, NCSBN, ADA) with the date it was checked. Practice questions are original, written for StudiUp, and are not official exam questions.\n\n## Exams\n${EX.map((e) => `- [${e.name}](${BASE}/${e.slug}/): ${e.full}. Guides: ${groupsOf(e.slug).map((g) => `[${GROUP_SHORT[g]}](${BASE}/${e.slug}/guides/${g}/)`).join(', ')}`).join('\n')}\n\n## Policy\n- [How we check facts](${BASE}/about/)\n`, { sitemap: false });
}

function notFound() {
  const body = `<section class="hero"><div class="wrap"><h1>This page took a study break.</h1><p class="lede">It may have moved. Pick an exam above or go to the <a href="/">guide home</a>.</p></div></section>`;
  write('/404.html', layout({ title: 'Page not found | StudiUp Guide', description: 'Page not found.', path: '/404.html', body }), { sitemap: false });
}

function statics() {
  for (const f of readdirSync(join(ROOT, 'public'))) copyFileSync(join(ROOT, 'public', f), join(OUT, f));
  // Security headers. Preview builds also tell search engines not to index anything.
  writeFileSync(join(OUT, '_headers'), `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: DENY${S.live ? '' : '\n  X-Robots-Tag: noindex, nofollow'}
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
`);
}

async function fonts() {
  // Same self-hosted fonts as studiup.app (OFL). Copied at build time; the site falls back to system fonts if this fails.
  const dir = join(OUT, 'fonts');
  mkdirSync(dir, { recursive: true });
  const local = join(ROOT, 'public-fonts');
  const names = ['bricolage-grotesque.woff2', 'figtree-400.woff2', 'figtree-500.woff2', 'figtree-600.woff2', 'figtree-700.woff2', 'figtree-800.woff2', 'instrument-serif-italic.woff2'];
  for (const n of names) {
    if (existsSync(join(local, n))) { copyFileSync(join(local, n), join(dir, n)); continue; }
    try {
      const r = await fetch(`https://studiup.app/fonts/${n}`, { signal: AbortSignal.timeout(10000) });
      if (r.ok) writeFileSync(join(dir, n), Buffer.from(await r.arrayBuffer()));
      else console.warn(`font ${n}: HTTP ${r.status}, using system font`);
    } catch (err) { console.warn(`font ${n}: ${err.message}, using system font`); }
  }
}


homePage();
for (const e of EX) {
  hubPage(e);
  bookPage(e);
  for (const g of groupsOf(e.slug)) guidePage(e, g);
  qotdPages(e);
}
newsPages();
aboutPage();
notFound();
feeds();
statics();
await fonts();
console.log(`built ${new Set(urls).size} pages for ${TODAY} (${S.live ? 'live' : 'preview'})`);
if (held.length) console.log(`held back until confirmed: ${[...new Set(held)].join(', ')}`);
