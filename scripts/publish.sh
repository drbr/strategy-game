#!/bin/bash
# Publishes the game to GitHub Pages: makes a production build, commits it to the gh-pages branch, and
# pushes that. It never switches branches or touches your files, apart from rebuilding dist.
#
#   npm run publish
set -euo pipefail
cd "$(dirname "$0")/.."

BRANCH=gh-pages
REMOTE=origin

if ! git remote get-url "$REMOTE" > /dev/null 2>&1; then
  echo "There's no \"$REMOTE\" remote to publish to. Add one with: git remote add $REMOTE <url>" >&2
  exit 1
fi
# Otherwise, the published version wouldn't match any commit
if [ -n "$(git status --porcelain)" ]; then
  echo 'There are uncommitted changes. Commit them before publishing.' >&2
  exit 1
fi

npm run typecheck
npm test
npm run build
# Tells GitHub to serve the files as they are, instead of processing them with Jekyll
touch dist/.nojekyll

# Continue from what's already published, if there is anything
parent=
if [ -n "$(git ls-remote --heads "$REMOTE" "refs/heads/$BRANCH")" ]; then
  git fetch --quiet "$REMOTE" "refs/heads/$BRANCH"
  parent=$(git rev-parse FETCH_HEAD)
fi

# Commit dist as the root of the branch, using a temporary index instead of the real one
index_dir=$(mktemp -d)
trap 'rm -rf "$index_dir"' EXIT
export GIT_INDEX_FILE="$index_dir/index"
git --work-tree=dist add --all --force .
tree=$(git write-tree)

if [ -n "$parent" ] && [ "$tree" = "$(git rev-parse "$parent^{tree}")" ]; then
  echo 'This version is already published.'
  exit 0
fi

commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Publish $(git rev-parse --short HEAD)")
git push "$REMOTE" "$commit:refs/heads/$BRANCH"
echo "Published to the $BRANCH branch. GitHub Pages can take a minute or two to update."
