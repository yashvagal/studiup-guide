# StudiUp Guide (guide.studiup.app)

A self-running exam news site for the LSAT, MCAT, GRE, GMAT, NCLEX and DAT. Frontpaged's agents find, write and check; this repo owns the site, the rules and the gates. Plan and decisions: Side Projects doc `claude/studiup-status.md` (section "Exam news site"), GitHub studiup-website#3, frontpaged#3.

## How it fits together
- `data/facts/<exam>.json`: every date, deadline, fee and format value, each with `match` (the exact text on the official page), `source_url` (official domains only, see `config/sources.json`), `checked_at` and `status` (`verified` or `rechecking`). Guides and "coming up" boxes are built from these files, so one change updates every page.
- `content/news/*.md`: news posts. JSON front matter between `---` lines, Markdown body (see the NCLEX example).
- `data/qotd/<exam>.json`: question of the day pool, exported read-only from the StudiUp bank. One per day, no repeats within 90 days when the pool has 90+.
- `config/links.json`: where every app button goes. Only Yash edits it. `/go/<exam>?to=web|play&from=<page>` sends readers to a clean address (no tracking tags) and counts the click in Workers Analytics Engine (dataset studiup_guide_go_clicks).
- `config/site.json`: `live`, `approvedKinds`, limits, `publishingPaused`. Only Yash edits it.
- `build/build.mjs`: builds `dist/` with no dependencies. `checks/`: the gates.

## The gates (both run before anything goes live)
1. Frontpaged's own checks (writer, claim checker, Judge, source check).
2. This repo. `.github/workflows/checks.yml` runs on every push and PR; on main it records each value it confirmed on its official page in `data/state/verified.json`. `bash build/cf-build.sh` (the Cloudflare Pages build command) refuses to deploy any shown value that isn't in that list, so a post goes live only after the checks confirm it:
   - `check-content.mjs`: schema, approved kinds, StudiUp claim rules, one quote under 15 words, daily caps, official source domains, every $ amount in a post backed by a checked fact.
   - `check-sources.mjs`: opens each official page and confirms every changed date, deadline and fee appears on it. No match, no deploy.
   - `check-links.mjs`: internal links resolve.

## How Frontpaged publishes (interface)
- Commit one file per post to `content/news/` (or a facts update to `data/facts/<exam>.json`) on `main` with the fine-grained token that only reaches this repo.
- Front matter fields: `kind` ("news"), `exam`, `slug`, `date` (YYYY-MM-DD, ET), `title`, `summary`, `author` ("StudiUp editors"), `frontpaged_run`, `sources` [{url, title}], `facts` [{label, value, match[], source_url, source_name, checked_at}].
- A page kind not in `config/site.json` `approvedKinds` must arrive as a pull request for Yash. At most 2 posts per exam per day.
- If `publishingPaused` is true, pushes from anyone but Yash fail.

## Upkeep agent (`.github/workflows/upkeep.yml`)
- Daily 12:10 AM ET: re-checks every fact (moved values become "Being re-checked, see <body>"), checks links, rebuilds (new question of the day). Problems open an `upkeep` issue assigned to Yash, which Frontpaged picks up as a guide update.
- Mondays 8 AM ET: weekly report issue assigned to Yash (GitHub emails him).

## Off switches
1. Pause publishing: Frontpaged Settings > Agents > StudiUp site off, and/or `publishingPaused: true` in `config/site.json`.
2. Roll back: Cloudflare > Workers & Pages > studiup-guide > Deployments > pick an earlier one > Rollback.
3. Take down: Cloudflare > studiup-guide > Settings > Variables: `SITE_OFF` = `1`, then redeploy. Every page except /about shows "back soon".

## Live (since Dec 5, 2026)
`live: true` in `config/site.json`; custom domain `guide.studiup.app` (proxied CNAME in the studiup.app Cloudflare zone). `studiup-guide.pages.dev` redirects to it, and branch previews (`<branch>.studiup-guide.pages.dev`) send `X-Robots-Tag: noindex`. Setting `live: false` brings back noindex, the preview bar and a robots.txt that blocks crawlers.

## Map for agents

Before changing a table, a page, a schedule, a webhook or a deploy setting, open [map/AGENTS.md](map/AGENTS.md): what each piece is, what a change hits, and what outside services point in.
