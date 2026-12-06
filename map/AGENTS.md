# StudiUp guide map

guide.studiup.app: the exam news and guide site that Frontpaged's site desk publishes to, with official-source checks before every deploy. The code stays the source of truth; cards cite it.

## Shelf

| Cluster | Covers |
|---|---|
| [deploy](objects/deploy/_index.md) | Build, hosting and scheduled configs: 2 |

## Names that collide

- None noted.

## Before any push

Cloudflare Pages builds with build/cf-build.sh; the checks workflow (every push and PR) and upkeep workflow are held: Yash's GitHub Actions minutes for private repos ran out Dec 5, 2026; private-repo workflows are held until Jan 2, 2027. Roll back in Cloudflare > Workers & Pages > studiup-guide > Deployments.

## Route

| If | Go to |
|---|---|
| learning how to read the map | [CONTEXT.md](CONTEXT.md) |
| changing a table or config | its cluster's `_index.md`, then the card |
| changing a schedule or callback | [processes/CONTEXT.md](processes/CONTEXT.md) |
| about to change anything: what moves, and what outside points in | [effects/CONTEXT.md](effects/CONTEXT.md) |
