#!/usr/bin/env bash
# Cloudflare Pages build command: bash build/cf-build.sh  (output directory: dist)
# The same gate as GitHub Actions, so nothing that fails a check can go live.
set -euo pipefail
node checks/check-content.mjs --main
node checks/check-sources.mjs --since-last-commit
node build/build.mjs
node checks/check-links.mjs
