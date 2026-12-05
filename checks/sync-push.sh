#!/usr/bin/env bash
# Commit data/ changes from a workflow and push, even if another workflow pushed first.
# data/state/verified.json is merged (union of both sides); for any other clash our fresher result wins.
set -euo pipefail
msg="$1"
git config user.name "studiup-guide-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add data
git diff --cached --quiet && { echo "nothing to save"; exit 0; }
git commit -q -m "$msg"
for attempt in 1 2 3; do
  if git pull --rebase -q origin main; then git push -q origin HEAD:main && exit 0; fi
  # Resolve a rebase clash: during a rebase, stage 2 is upstream and stage 3 is our commit.
  for f in $(git diff --name-only --diff-filter=U); do
    if [ "$f" = "data/state/verified.json" ]; then
      node -e 'const [a,b]=[2,3].map(n=>{try{return JSON.parse(require("child_process").execSync(`git show :${n}:${process.argv[1]}`))}catch{return {}}});const m={...a};for(const[k,v]of Object.entries(b))if(!m[k]||m[k]<v)m[k]=v;require("fs").writeFileSync(process.argv[1],JSON.stringify(Object.fromEntries(Object.entries(m).sort()),null,1)+"\n")' "$f"
    else
      git checkout --theirs -- "$f"
    fi
    git add "$f"
  done
  GIT_EDITOR=true git rebase --continue && git push -q origin HEAD:main && exit 0
  sleep 5
done
echo "could not push after 3 tries"; exit 1
