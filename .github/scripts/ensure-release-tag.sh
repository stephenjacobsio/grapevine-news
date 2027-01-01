#!/usr/bin/env bash
# Run only after the exact source revision passes CI; never force or move a tag.
set -euo pipefail
: "${RELEASE_TAG:?}" "${RELEASE_SHA:?}" "${RELEASE_EVENT:?}"
test "$(git rev-parse HEAD)" = "$RELEASE_SHA"
git fetch --tags origin refs/heads/master:refs/remotes/origin/master
git merge-base --is-ancestor "$RELEASE_SHA" origin/master

tag_ref="refs/tags/$RELEASE_TAG"
# Consult the remote rather than trusting stale local tags from checkout.
remote_refs=$(git ls-remote --tags origin "$tag_ref" "$tag_ref^{}")
if [[ -n "$remote_refs" ]]; then
  remote_sha=$(awk -v peeled="$tag_ref^{}" -v direct="$tag_ref" '
    $2 == direct { sha=$1 }
    $2 == peeled { peeled_sha=$1 }
    END { print peeled_sha ? peeled_sha : sha }' <<< "$remote_refs")
  if [[ "$remote_sha" != "$RELEASE_SHA" || "$(git rev-parse "$tag_ref^{commit}")" != "$RELEASE_SHA" ]]; then
    echo "Release tag already belongs to a different commit; refusing to move it." >&2
    exit 1
  fi
  echo "Existing release tag matches the verified revision."
  exit 0
fi

# A tag-push run must never recreate a deleted tag. A dispatch can create a new
# annotated tag, but only for the current master commit selected and tested.
! git show-ref --verify --quiet "$tag_ref" || { echo "Local tag missing on remote; refusing to recreate it." >&2; exit 1; }
test "$RELEASE_EVENT" = workflow_dispatch
test "$(git rev-parse origin/master)" = "$RELEASE_SHA"
git -c user.name='github-actions[bot]' \
    -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    tag -a "$RELEASE_TAG" "$RELEASE_SHA" -m "Grapevine News $RELEASE_TAG"
git push origin "$tag_ref"
