#!/usr/bin/env bash
# Pushes the images that "docker compose build" made to Docker Hub, tagged with
# the commit and with "latest". Run by the CI pipeline (Jenkinsfile.ci) on main.
#
# Needs:
#   DOCKERHUB_USER, DOCKERHUB_TOKEN   Docker Hub user + access token (Jenkins credential "dockerhub")
#   IMAGE_TAG          tag to push (default: short git commit)
#   COMPOSE_PROJECT    compose project that built the images (default: food-delivery-ci)
set -euo pipefail

: "${DOCKERHUB_USER:?missing}" "${DOCKERHUB_TOKEN:?missing}"
DOCKERHUB_USER="$(echo "$DOCKERHUB_USER" | tr '[:upper:]' '[:lower:]')"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short=12 HEAD)}"
COMPOSE_PROJECT="${COMPOSE_PROJECT:-food-delivery-ci}"
# Keep using the rootless Docker daemon after switching to a temp Docker config
export DOCKER_HOST="${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}"
# Log in with a throwaway Docker config, so the token is never saved in the
# agent user's ~/.docker on a shared PC.
export DOCKER_CONFIG
DOCKER_CONFIG="$(mktemp -d)"
trap 'docker logout >/dev/null 2>&1 || true; rm -rf "$DOCKER_CONFIG"' EXIT

echo "$DOCKERHUB_TOKEN" | docker login --username "$DOCKERHUB_USER" --password-stdin >/dev/null

for svc in backend frontend; do
  image="docker.io/$DOCKERHUB_USER/food-delivery-$svc"
  echo "==> Pushing $image:$IMAGE_TAG"
  docker tag "${COMPOSE_PROJECT}-${svc}" "$image:$IMAGE_TAG"
  docker tag "${COMPOSE_PROJECT}-${svc}" "$image:latest"
  docker push --quiet "$image:$IMAGE_TAG"
  docker push --quiet "$image:latest"
done

echo "Pushed food-delivery-backend and food-delivery-frontend:$IMAGE_TAG to Docker Hub ($DOCKERHUB_USER)"
