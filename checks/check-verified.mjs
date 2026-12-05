// Cloudflare build gate (offline): every value shown on the site must have been confirmed on its
// official page by the GitHub source check (fingerprint in data/state/verified.json).
// Values marked "rechecking" are exempt because the site doesn't show them.
import { exams, facts, posts, fingerprint, readVerified } from '../build/lib.mjs';

const verified = readVerified();
const missing = [];
for (const e of exams()) for (const f of facts(e.slug).facts) if (f.status !== 'rechecking' && !verified[fingerprint(f)]) missing.push(`data/facts/${e.slug}.json ${f.id}: ${f.label} = ${f.value}`);
for (const p of posts()) for (const f of p.meta.facts || []) if (!verified[fingerprint(f)]) missing.push(`${p.path.split('/content/')[1]} "${f.label}" = ${f.value}`);
if (missing.length) {
  for (const m of missing) console.log(`NOT VERIFIED  ${m}`);
  console.log(`\n${missing.length} value(s) not yet confirmed on their official page by the source check. They go live after the "checks" workflow confirms them.`);
  process.exit(1);
}
console.log('every shown value is confirmed on its official page');
