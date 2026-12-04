#!/usr/bin/env bash
# Deploys the images that "docker compose build" made to Azure Container Apps,
# through GitHub Container Registry (ghcr.io, public packages).
# Run by the Jenkins "Deploy to Azure" stage; also works by hand on any PC
# with Docker and the Azure CLI.
#
# Needs these environment variables:
#   AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_TENANT_ID   (Jenkins credentials)
#   GHCR_USER, GHCR_TOKEN   GitHub user + token with write:packages (Jenkins credential)
#   GHCR_OWNER         GitHub owner of the packages (default: GHCR_USER)
#   IMAGE_TAG          tag to deploy, e.g. the git commit (default: git HEAD)
#   COMPOSE_PROJECT    compose project that built the images (default: food-delivery-ci)
#   RESOURCE_GROUP     default: rg-fooddelivery
#   PROJECT            default: fooddelivery (the Terraform "project" variable)
set -euo pipefail

: "${AZURE_CLIENT_ID:?missing}" "${AZURE_CLIENT_SECRET:?missing}" "${AZURE_TENANT_ID:?missing}"
: "${GHCR_USER:?missing}" "${GHCR_TOKEN:?missing}"
GHCR_OWNER="$(echo "${GHCR_OWNER:-$GHCR_USER}" | tr '[:upper:]' '[:lower:]')"
REGISTRY="ghcr.io/$GHCR_OWNER"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse HEAD)}"
COMPOSE_PROJECT="${COMPOSE_PROJECT:-food-delivery-ci}"
RESOURCE_GROUP="${RESOURCE_GROUP:-rg-fooddelivery}"
PROJECT="${PROJECT:-fooddelivery}"
BACKEND_APP="ca-${PROJECT}-backend"
FRONTEND_APP="ca-${PROJECT}-frontend"

# A Jenkins agent without the Azure CLI gets it installed in the agent user's
# home folder (no sudo), once; later builds reuse it.
export PATH="$HOME/.local/bin:$PATH"
if ! command -v az >/dev/null 2>&1; then
  bash "$(dirname "$0")/install-tools.sh"
fi

# Keep this build's Azure login apart from anything else on the machine,
# and remove it at the end, even when a step fails.
export AZURE_CONFIG_DIR
AZURE_CONFIG_DIR="$(mktemp -d)"
export AZURE_EXTENSION_DIR="${AZURE_EXTENSION_DIR:-$HOME/.azure/cliextensions}"
cleanup() {
  docker logout ghcr.io >/dev/null 2>&1 || true
  az logout >/dev/null 2>&1 || true
  rm -rf "$AZURE_CONFIG_DIR"
}
trap cleanup EXIT

echo "==> Signing in to Azure"
az login --service-principal --username "$AZURE_CLIENT_ID" --password "$AZURE_CLIENT_SECRET" \
  --tenant "$AZURE_TENANT_ID" --output none
az extension show --name containerapp >/dev/null 2>&1 ||
  az extension add --name containerapp --yes --only-show-errors

echo "==> Signing in to ghcr.io"
echo "$GHCR_TOKEN" | docker login ghcr.io --username "$GHCR_USER" --password-stdin >/dev/null

echo "==> Pushing images tagged $IMAGE_TAG to $REGISTRY"
for svc in backend frontend; do
  image="$REGISTRY/food-delivery-$svc"
  docker tag "${COMPOSE_PROJECT}-${svc}" "$image:$IMAGE_TAG"
  docker tag "${COMPOSE_PROJECT}-${svc}" "$image:latest"
  docker push --quiet "$image:$IMAGE_TAG"
  docker push --quiet "$image:latest"
done

# Azure pulls without a login, so the packages must be public.
for svc in backend frontend; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://ghcr.io/token?scope=repository:$GHCR_OWNER/food-delivery-$svc:pull")"
  if [ "$code" != 200 ]; then
    echo "ghcr.io/$GHCR_OWNER/food-delivery-$svc is private. Make it public once:"
    echo "  https://github.com/users/$GHCR_OWNER/packages/container/food-delivery-$svc/settings"
    echo "  > Danger Zone > Change visibility > Public. Then rebuild."
    exit 1
  fi
done

echo "==> Updating container apps"
# Backend first, so the new frontend never talks to an old API.
az containerapp update --name "$BACKEND_APP" --resource-group "$RESOURCE_GROUP" \
  --image "$REGISTRY/food-delivery-backend:$IMAGE_TAG" --output none --only-show-errors
az containerapp update --name "$FRONTEND_APP" --resource-group "$RESOURCE_GROUP" \
  --image "$REGISTRY/food-delivery-frontend:$IMAGE_TAG" --output none --only-show-errors

URL="https://$(az containerapp show --name "$FRONTEND_APP" --resource-group "$RESOURCE_GROUP" \
  --query properties.configuration.ingress.fqdn -o tsv)"

echo "==> Smoke test $URL"
# Apps scale to zero when idle and the API waits for MongoDB: allow ~3 minutes.
for i in $(seq 1 18); do
  if curl -fsS --max-time 20 "$URL/healthz" >/dev/null &&
     curl -fsS --max-time 20 "$URL/api/health"; then
    echo
    echo "Deployed $IMAGE_TAG: $URL"
    exit 0
  fi
  echo "Not ready yet ($i/18), retrying in 10s ..."
  sleep 10
done

echo "Site did not become healthy. Logs: az containerapp logs show -n $BACKEND_APP -g $RESOURCE_GROUP"
exit 1
