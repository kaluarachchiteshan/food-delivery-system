#!/usr/bin/env bash
# Checks that both images exist on Docker Hub with the given tag and are public
# (the VM pulls them without a login). Run by the CD pipeline before deploying.
#
# Needs: DOCKERHUB_USER, IMAGE_TAG
set -euo pipefail

: "${DOCKERHUB_USER:?missing}" "${IMAGE_TAG:?missing}"
DOCKERHUB_USER="$(echo "$DOCKERHUB_USER" | tr '[:upper:]' '[:lower:]')"

for svc in backend frontend; do
  repo="$DOCKERHUB_USER/food-delivery-$svc"
  # Without a login, Docker Hub answers 200 only for a public repository that has this tag.
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://hub.docker.com/v2/repositories/$repo/tags/$IMAGE_TAG")"
  if [ "$code" = 200 ]; then
    echo "OK: docker.io/$repo:$IMAGE_TAG"
  else
    echo "docker.io/$repo:$IMAGE_TAG was not found (HTTP $code)."
    echo "  - Did the CI pipeline push this tag? (CI pushes only from main)"
    echo "  - Is the repository public? https://hub.docker.com/repository/docker/$repo/settings"
    exit 1
  fi
done
