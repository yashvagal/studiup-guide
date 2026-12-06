// Gate 2: runs on every push and pull request before Cloudflare Pages deploys.
// Checks schema, approved page kinds, StudiUp claim rules, quote length, daily caps and source domains.
// Usage: node checks/check-content.mjs            (all files)
//        node checks/check-content.mjs --main     (also refuse unapproved kinds: used on the main branch)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, exams, site, sources, facts, posts, qotdPool, domainAllowed, booking, bookingDomains } from '../build/lib.mjs';

const S = site();
const EX = exams().map((e) => e.slug);
const SRC = sources();
const onMain = process.argv.includes('--main');
const errors = [];
const warn = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);

if (S.publishingPaused && process.env.GITHUB_ACTOR && process.env.GITHUB_ACTOR !== 'yashvagal') {
  err('config/site.json', 'publishing is paused (publishingPaused: true); only Yash can push right now');
}

// --- StudiUp claim rules (text written for the site; question bank items are checked separately below)
const CLAIMS = [
  [/\bguarantee(d|s)?\b/i, 'no guarantees'],
  [/\b(raise|boost|increase|improve|jump|add)\w*\s+(your\s+)?(score|scores)\b/i, 'no score promises'],
  [/\b\d+\+?\s*(-|to)?\s*\d*\s*points?\s+(higher|more|increase|gain|boost)/i, 'no point gains'],
  [/\bpoints?\s+gain/i, 'no point gains'],
  [/\b(predict(ed|s)?|projected)\s+(score|scores|result|pass)/i, 'no score or pass predictions'],
  [/\bscore\s+prediction/i, 'no score predictions'],
  [/\b(you('ll| will)|sure to|certain to)\s+pass\b/i, 'no pass promises'],
  [/\bpass\s+(rate|guarantee)/i, 'no pass claims'],
  [/\b(ace|crush|dominate)\s+(the|your)\b/i, 'practice language only'],
  [/\bofficial\s+(question|test|prep|practice|partner|material)s?\b/i, 'never call our content official'],
  [/\b(endorsed|approved|recommended)\s+by\s+(lsac|aamc|ets|gmac|ncsbn|ada)\b/i, 'no endorsement claims'],
  [/\b(#1|number one|best)\s+(app|prep|course)\b/i, 'no superlatives'],
  [/\b(testimonial|5-star|five-star)\b/i, 'no reviews or testimonials'],
];
function lint(where, text) {
  const t = text.replace(/not affiliated with or endorsed by[^.]*\./gi, '').replace(/not (an )?official[^.]*\./gi, '');
  for (const [re, why] of CLAIMS) if (re.test(t)) err(where, `claim rule (${why}): "${t.match(re)[0]}"`);
  const quotes = [...text.matchAll(/(^|\n)> (.+)|"([^"]{25,})"/g)];
  if (quotes.length > S.limits.quotesPerPage) err(where, `more than ${S.limits.quotesPerPage} quote`);
  for (const q of quotes) {
    const words = (q[2] || q[3] || '').trim().split(/\s+/).length;
    if (words > S.limits.quoteMaxWords) err(where, `quote longer than ${S.limits.quoteMaxWords} words`);
  }
}
const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const MONEY_OR_DATE = /\$\s?\d|\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i;

function checkFact(where, f, exam) {
  for (const k of ['label', 'value', 'source_url', 'checked_at']) if (!f[k]) err(where, `fact missing ${k}`);
  if (!Array.isArray(f.match) || !f.match.length) err(where, 'fact needs match: the exact text that appears on the official page');
  if (f.source_url && !domainAllowed(f.source_url, SRC[exam] || [])) err(where, `source ${f.source_url} is not an official ${exam} domain (${(SRC[exam] || []).join(', ')})`);
  if (f.checked_at && !isoDate(f.checked_at)) err(where, 'checked_at must be YYYY-MM-DD');
  if (f.date && !isoDate(f.date)) err(where, 'date must be YYYY-MM-DD');
  if (f.status && !['verified', 'rechecking'].includes(f.status)) err(where, 'status must be verified or rechecking');
  if (f.checked_at) {
    const age = (Date.now() - Date.parse(f.checked_at)) / 86400000;
    if (age > S.factMaxAgeDays && f.status !== 'rechecking') warn.push(`${where}: checked ${Math.floor(age)} days ago (re-check due)`);
  }
}

// --- facts files
for (const exam of EX) {
  const p = `data/facts/${exam}.json`;
  if (!existsSync(join(ROOT, p))) { err(p, 'missing'); continue; }
  const f = facts(exam);
  if (f.exam !== exam) err(p, 'exam field does not match file name');
  const ids = new Set();
  for (const row of f.facts) {
    if (ids.has(row.id)) err(p, `duplicate id ${row.id}`);
    ids.add(row.id);
    if (!['dates', 'fees', 'format', 'scores', 'changes'].includes(row.group)) err(`${p} ${row.id}`, 'unknown group');
    checkFact(`${p} ${row.id}`, row, exam);
  }
  for (const [g, n] of Object.entries(f.notes || {})) lint(`${p} notes.${g}`, n);
}

// --- news posts
const perDay = {};
for (const post of posts()) {
  const m = post.meta;
  const where = post.path.replace(ROOT, '');
  for (const k of ['kind', 'exam', 'slug', 'date', 'title', 'summary', 'sources']) if (!m[k]) err(where, `front matter missing ${k}`);
  if (!EX.includes(m.exam)) err(where, `unknown exam ${m.exam}`);
  if (!Object.keys(S.kinds).includes(m.kind)) err(where, `unknown kind ${m.kind}`);
  if (onMain && S.live && !S.approvedKinds.includes(m.kind)) err(where, `kind "${m.kind}" is not approved yet; the first one must come as a pull request for Yash`);
  if (!/^[a-z0-9-]{3,90}$/.test(m.slug || '')) err(where, 'slug must be lowercase letters, numbers and dashes');
  if (!isoDate(m.date)) err(where, 'date must be YYYY-MM-DD');
  if (!Array.isArray(m.sources) || !m.sources.length) err(where, 'needs at least one source');
  for (const s of m.sources || []) if (!/^https:\/\//.test(s.url || '')) err(where, `source url must be https: ${s.url}`);
  for (const f of m.facts || []) checkFact(`${where} fact "${f.label}"`, f, m.exam);
  // Any dollar amount or date written in the post must be backed by a checked fact from an official page.
  const text = `${m.title}\n${m.summary}\n${post.body}`;
  const backed = (m.facts || []).flatMap((f) => [f.value, ...f.match]).join(' ');
  for (const hit of text.match(new RegExp(MONEY_OR_DATE, 'gi')) || []) {
    const norm = hit.replace(/\s+/g, ' ').trim();
    const money = norm.match(/\$\s?(\d[\d,.]*)/);
    const ok = money ? backed.includes(`$${money[1]}`) : true; // dates are checked against facts below
    if (!ok) err(where, `"${norm}" has no matching checked fact (add it to facts with its official source)`);
  }
  lint(where, text);
  const key = `${m.exam}:${m.date}`;
  perDay[key] = (perDay[key] || 0) + 1;
  if (perDay[key] > S.limits.newsPerExamPerDay) err(where, `more than ${S.limits.newsPerExamPerDay} ${m.exam} posts on ${m.date}`);
}

// --- Book your test pages: official links only, and no dates or fees typed into the steps
// (dates and fees on those pages come from the checked facts files). Until Yash adds "book" to
// approvedKinds, the production build leaves these pages out (branch previews still show them).
const BD = bookingDomains();
for (const exam of EX) {
  const b = booking(exam);
  if (!b) continue;
  const where = `data/booking/${exam}.json`;
  for (const k of ['intro', 'where', 'dateMode', 'primary', 'book', 'steps', 'ready', 'links', 'source']) if (!b[k]) err(where, `missing ${k}`);
  if (!['admin', 'pick'].includes(b.dateMode)) err(where, 'dateMode must be admin or pick');
  if (b.dateMode === 'admin' && !b.deadlineLabel) err(where, 'admin dates need a deadlineLabel');
  const allowed = BD[exam] || [];
  const urls = [b.primary, b.book, b.source, ...(b.links || []), ...(b.steps || []).map((st) => st.link).filter(Boolean)].map((l) => l && l.url);
  for (const u of urls) {
    if (!/^https:\/\//.test(u || '')) err(where, `link must be https: ${u}`);
    else if (!domainAllowed(u, allowed)) err(where, `${u} is not an allowed ${exam} booking domain (${allowed.join(', ')})`);
  }
  const text = [b.intro, b.where, ...(b.steps || []).flatMap((st) => [st.title, st.text]), ...(b.ready || [])].join('\n');
  const hit = text.match(new RegExp(MONEY_OR_DATE, 'i'));
  if (hit) err(where, `"${hit[0]}" typed into booking text; dates and fees must come from data/facts`);
  lint(where, text);
}
if (EX.some((x) => booking(x)) && !S.approvedKinds.includes('book')) warn.push('kind "book" is waiting for Yash: the live site leaves the Book your test pages out until it is in approvedKinds');

// --- about page and question pool
lint('content/pages/about.md', readFileSync(join(ROOT, 'content/pages/about.md'), 'utf8'));
for (const exam of EX) {
  const pool = qotdPool(exam).items || [];
  if (!pool.length) { warn.push(`data/qotd/${exam}.json: no questions yet`); continue; }
  if (pool.length < 90) warn.push(`data/qotd/${exam}.json: ${pool.length} questions (90+ avoids repeats within 90 days)`);
  for (const q of pool) {
    const where = `data/qotd/${exam}.json ${q.id}`;
    if (!q.id || !q.stem || !Array.isArray(q.choices) || q.choices.length < 4 || !q.answer || !q.explanation) err(where, 'needs id, stem, 4+ choices, answer, explanation');
    else if (!q.choices.some((c) => c.id === q.answer)) err(where, 'answer is not one of the choices');
  }
}

for (const w of warn) console.log(`warn  ${w}`);
if (errors.length) {
  for (const e of errors) console.log(`FAIL  ${e}`);
  console.log(`\n${errors.length} problem(s). Nothing goes live until they are fixed.`);
  process.exit(1);
}
console.log(`content ok (${EX.length} exams, ${posts().length} posts)`);
