---
type: object
cluster: deploy
universe: live
status: verified
verified: 2026-12-06 @ dc7cfb0
entity: .github/workflows/upkeep.yml
description: "GitHub Actions workflow upkeep.yml: runs on manual, schedule 10 5 * * *, schedule 0 13 * * 1"
---

# Workflow upkeep.yml

GitHub Actions workflow upkeep.yml: runs on manual, schedule 10 5 * * *, schedule 0 13 * * 1.

## Shape

- Triggers: manual, schedule 10 5 * * *, schedule 0 13 * * 1
- Note: Yash's GitHub Actions minutes for private repos ran out Dec 5, 2026; held until Jan 2, 2027.

## If you change this

- **Hits:** whatever the workflow builds or deploys.
- **Does not hit:** the code's behavior until the next build or deploy.

## See

- Source: `.github/workflows/upkeep.yml`
