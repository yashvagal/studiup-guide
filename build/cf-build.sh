#!/usr/bin/env bash
# Cloudflare Pages build command: bash build/cf-build.sh  (output directory: dist)
# Offline gate. Content rules must pass. Values the GitHub "checks" workflow hasn't confirmed on their
# official page yet (data/state/verified.json) are held back by the build, not shown, and appear on the
# next build after the checks confirm them. So nothing unchecked goes live, and a new post never fails a build.
set -euo pipefail
node checks/check-content.mjs --main
node checks/check-verified.mjs || true
node build/build.mjs
node checks/check-links.mjs
