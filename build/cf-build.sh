#!/usr/bin/env bash
# Cloudflare Pages build command: bash build/cf-build.sh  (output directory: dist)
# Offline gate: content rules, then every shown value must already be confirmed on its official page
# by the GitHub "checks" workflow (data/state/verified.json). Nothing unchecked can go live.
set -euo pipefail
node checks/check-content.mjs --main
node checks/check-verified.mjs
node build/build.mjs
node checks/check-links.mjs
