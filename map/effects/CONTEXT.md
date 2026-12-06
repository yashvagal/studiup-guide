# Effects: what to open before a change

## By code area

| If you change | Open first |
|---|---|
| `.github/workflows/checks.yml` | [checks.yml](../objects/deploy/github-workflows-checks-yml.md) |
| `.github/workflows/upkeep.yml` | [upkeep.yml](../objects/deploy/github-workflows-upkeep-yml.md) |

## Outside consumers (what points into this repo)

| Outside | Points at |
|---|---|
| Cloudflare Pages | guide.studiup.app |
| Frontpaged site desk | publishes news, guide updates and the question of the day |
| Official exam pages (LSAC, AAMC, ETS, GMAC, NCSBN, ADA) | check-sources.mjs confirms every date and fee |
