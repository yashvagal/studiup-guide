// Shared helpers for the build and the checks. No dependencies.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const ROOT = new URL('..', import.meta.url).pathname;
export const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

export const exams = () => readJson('config/exams.json');
export const site = () => readJson('config/site.json');
export const links = () => readJson('config/links.json');
export const sources = () => readJson('config/sources.json');
export const facts = (exam) => readJson(`data/facts/${exam}.json`);
export const qotdPool = (exam) => {
  const p = join(ROOT, `data/qotd/${exam}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { items: [] };
};

export const booking = (exam) => {
  const p = join(ROOT, `data/booking/${exam}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
};
export const bookingDomains = () => readJson('config/booking-domains.json');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Today's date in Eastern Time as YYYY-MM-DD (the site's day turns over at midnight ET).
export function todayET(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}
export const dayNumber = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);
export const isoFromDay = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
export function prettyDate(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// Question of the day: a fixed shuffle of the pool (seeded by exam), stepped one item per day.
// With a pool of 90+ items nothing repeats within 90 days.
function seeded(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}
export function qotdOrder(exam, items) {
  const rnd = seeded(`studiup-guide:${exam}`);
  const order = items.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
export function qotdFor(exam, items, iso) {
  if (!items.length) return null;
  const order = qotdOrder(exam, items);
  return items[order[((dayNumber(iso) % order.length) + order.length) % order.length]];
}

// Tiny Markdown: headings, paragraphs, lists, links, bold, italic, blockquote. Raw HTML is escaped.
export function md(src) {
  const inline = (t) =>
    esc(t)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_, a, h) => `<a href="${h}"${h.startsWith('http') ? ' rel="noopener"' : ''}>${a}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  const out = [];
  let list = null;
  for (const block of src.trim().split(/\n{2,}/)) {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*[-*] /.test(l))) {
      out.push(`<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`);
    } else if (lines.every((l) => /^\s*\d+\. /.test(l))) {
      out.push(`<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+\. /, ''))}</li>`).join('')}</ol>`);
    } else if (/^#{2,4} /.test(block)) {
      const n = block.match(/^#+/)[0].length;
      out.push(`<h${n}>${inline(block.replace(/^#+ /, ''))}</h${n}>`);
    } else if (block.startsWith('> ')) {
      out.push(`<blockquote>${inline(block.replace(/^> /gm, ''))}</blockquote>`);
    } else {
      out.push(`<p>${inline(lines.join(' '))}</p>`);
    }
  }
  void list;
  return out.join('\n');
}

// Front matter: JSON between --- lines (strict and easy for agents to write).
export function readPost(path) {
  const raw = readFileSync(path, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${path}: missing --- front matter ---`);
  return { meta: JSON.parse(m[1]), body: m[2].trim(), path };
}
export function posts() {
  const dir = join(ROOT, 'content/news');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => readPost(join(dir, f)))
    .sort((a, b) => (a.meta.date < b.meta.date ? 1 : -1));
}
export const domainOf = (u) => new URL(u).hostname.replace(/^www\./, '');
export const domainAllowed = (u, allowed) => allowed.some((d) => domainOf(u) === d || domainOf(u).endsWith(`.${d}`));

// A fact's fingerprint: what the source check confirmed (page, exact text, shown value).
// data/state/verified.json lists fingerprints the GitHub source check confirmed; the Cloudflare build
// only deploys facts whose fingerprint is in that list, so an unchecked value can never go live.
export const fingerprint = (f) => createHash('sha256').update(`${f.source_url}|${f.match.join('|')}|${f.value}`).digest('hex').slice(0, 20);
export function readVerified() {
  const p = join(ROOT, 'data/state/verified.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
}
