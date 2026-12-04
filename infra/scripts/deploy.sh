#!/usr/bin/env bash
# Points the Azure Container Apps at images that CI pushed to Docker Hub.
# Run by the CD pipeline (Jenkinsfile.cd); also works by hand on any PC with the Azure CLI.
# Writes the site address to site-url.txt for the smoke test.
#
# Needs:
#   AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_TENANT_ID   (Jenkins credentials)
#   DOCKERHUB_USER     Docker Hub user that owns the images
#   IMAGE_TAG          tag to deploy (default: latest)
#   RESOURCE_GROUP     default: rg-fooddelivery
#   PROJECT            default: fooddelivery (the Terraform "project" variable)
set -euo pipefail

: "${AZURE_CLIENT_ID:?missing}" "${AZURE_CLIENT_SECRET:?missing}" "${AZURE_TENANT_ID:?missing}"
: "${DOCKERHUB_USER:?missing}"
DOCKERHUB_USER="$(echo "$DOCKERHUB_USER" | tr '[:upper:]' '[:lower:]')"
REGISTRY="docker.io/$DOCKERHUB_USER"
IMAGE_TAG="${IMAGE_TAG:-latest}"
RESOURCE_GROUP="${RESOURCE_GROUP:-rg-fooddelivery}"
PROJECT="${PROJECT:-fooddelivery}"
BACKEND_APP="ca-${PROJECT}-backend"
FRONTEND_APP="ca-${PROJECT}-frontend"

# Tools live in the agent user's home folder (no sudo). Install them once if missing.
export PATH="$HOME/.local/bin:$PATH"
if ! command -v az >/dev/null 2>&1; then
  bash "$(dirname "$0")/install-tools.sh"
fi

# Keep this build's Azure login apart from anything else on the machine,
# and remove it at the end, even when a step fails.
export AZURE_CONFIG_DIR
AZURE_CONFIG_DIR="$(mktemp -d)"
export AZURE_EXTENSION_DIR="${AZURE_EXTENSION_DIR:-$HOME/.azure/cliextensions}"
trap 'az logout >/dev/null 2>&1 || true; rm -rf "$AZURE_CONFIG_DIR"' EXIT

echo "==> Signing in to Azure"
az login --service-principal --username "$AZURE_CLIENT_ID" --password "$AZURE_CLIENT_SECRET" \
  --tenant "$AZURE_TENANT_ID" --output none
az extension show --name containerapp >/dev/null 2>&1 ||
  az extension add --name containerapp --yes --only-show-errors

# Backend first, so the new frontend never talks to an old API.
for app in "$BACKEND_APP:backend" "$FRONTEND_APP:frontend"; do
  name="${app%%:*}"; svc="${app##*:}"
  echo "==> $name -> $REGISTRY/food-delivery-$svc:$IMAGE_TAG"
  az containerapp update --name "$name" --resource-group "$RESOURCE_GROUP" \
    --image "$REGISTRY/food-delivery-$svc:$IMAGE_TAG" \
    --revision-suffix "j$(date +%s)" \
    --output none --only-show-errors
done

URL="https://$(az containerapp show --name "$FRONTEND_APP" --resource-group "$RESOURCE_GROUP" \
  --query properties.configuration.ingress.fqdn -o tsv)"
echo "$URL" > site-url.txt
echo "Deployed $IMAGE_TAG: $URL"
