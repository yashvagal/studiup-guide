// Writes the upkeep summary as Markdown (stdout) for the daily issue and the weekly report.
// Usage: node checks/upkeep-report.mjs --daily | --weekly
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, exams, facts, posts, todayET, isoFromDay, dayNumber, qotdPool } from '../build/lib.mjs';

const weekly = process.argv.includes('--weekly');
const TODAY = todayET();
const read = (p) => (existsSync(join(ROOT, p)) ? JSON.parse(readFileSync(join(ROOT, p), 'utf8')) : null);
const src = read('data/state/source-check.json');
const links = read('data/state/link-check.json');
const out = [];

if (!weekly) {
  const problems = [...(src?.failed || []), ...(links?.dead || [])];
  if (!problems.length) process.exit(0); // nothing to report: no issue is opened
  out.push(`Daily upkeep found things that need a look (${TODAY}).`, '');
  if (src?.failed?.length) {
    out.push('### Values no longer found on the official page', 'These now show "Being re-checked" on the site. Frontpaged picks this issue up as a guide update; the fix must go through both checks.', '');
    for (const f of src.failed) out.push(`- ${f}`);
    out.push('');
  }
  if (links?.dead?.length) { out.push('### Dead external links', ''); for (const d of links.dead) out.push(`- ${d}`); out.push(''); }
  if (src?.unreachable?.length) { out.push("### Pages that couldn't be read today (values kept for now)", ''); for (const u of src.unreachable) out.push(`- ${u}`); }
  console.log(out.join('\n'));
  process.exit(0);
}

const since = isoFromDay(dayNumber(TODAY) - 7);
const recent = posts().filter((p) => p.meta.date > since && p.meta.date <= TODAY);
out.push(`Weekly report for StudiUp Guide, week ending ${TODAY}.`, '');
out.push('### Facts', '');
out.push('| Exam | Values | Verified | Being re-checked | Oldest check |', '|---|---|---|---|---|');
const rechecking = [];
for (const e of exams()) {
  const f = facts(e.slug).facts;
  const rc = f.filter((x) => x.status === 'rechecking');
  rechecking.push(...rc.map((x) => `${e.name}: ${x.label} (${x.admin || x.group}) [${x.source_url}]`));
  out.push(`| ${e.name} | ${f.length} | ${f.length - rc.length} | ${rc.length} | ${f.map((x) => x.checked_at).sort()[0] || '-'} |`);
}
out.push('');
if (rechecking.length) { out.push('Being re-checked:', ''); for (const r of rechecking) out.push(`- ${r}`); out.push(''); }
out.push(`### New posts (${recent.length})`, '');
for (const p of recent) out.push(`- ${p.meta.date} ${p.meta.exam.toUpperCase()}: ${p.meta.title}`);
if (!recent.length) out.push('- None this week.');
out.push('');
out.push('### Links', '', links ? `${links.checked} external links checked, ${links.dead.length} dead.` : 'No link check results yet.', '');
for (const d of links?.dead || []) out.push(`- ${d}`);
out.push('### Question of the day', '');
for (const e of exams()) out.push(`- ${e.name}: ${(qotdPool(e.slug).items || []).length} questions in the pool`);
out.push('', '### Visits and app clicks', '', process.env.ANALYTICS_SUMMARY || 'Not connected yet. Once a read-only Cloudflare analytics token is added as the CF_ANALYTICS_TOKEN repository secret, this section lists visits and app clicks per exam and per page, and pages with visits but no app clicks get queued for a refresh.');
out.push('', '_Made by the upkeep agent. It may fix links, the sitemap and metadata on its own; new text, new facts and new page kinds always go through the checks and, the first time, through Yash._');
console.log(out.join('\n'));
