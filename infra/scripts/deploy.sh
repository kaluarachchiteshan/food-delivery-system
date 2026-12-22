#!/usr/bin/env bash
# Deploys images that CI pushed to Docker Hub to the Azure VM.
# Run by the CD pipeline (Jenkinsfile.cd); also works by hand on any PC with the Azure CLI.
# It runs vm-deploy.sh on the VM through Azure (az vm run-command), so no SSH
# key or open SSH port is needed. Writes the site address to site-url.txt.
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
REGISTRY="docker.io/$(echo "$DOCKERHUB_USER" | tr '[:upper:]' '[:lower:]')"
IMAGE_TAG="${IMAGE_TAG:-latest}"
RESOURCE_GROUP="${RESOURCE_GROUP:-rg-fooddelivery}"
PROJECT="${PROJECT:-fooddelivery}"
VM="vm-${PROJECT}"
SCRIPTS_DIR="$(cd "$(dirname "$0")" && pwd)"

if ! [[ "$IMAGE_TAG" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
  echo "IMAGE_TAG is not a valid image tag: $IMAGE_TAG"
  exit 1
fi

# Tools live in the agent user's home folder (no sudo). Install them once if missing.
export PATH="$HOME/.local/bin:$PATH"
if ! command -v az >/dev/null 2>&1; then
  bash "$SCRIPTS_DIR/install-tools.sh"
fi

# Keep this build's Azure login apart from anything else on the machine,
# and remove it at the end, even when a step fails.
export AZURE_CONFIG_DIR
AZURE_CONFIG_DIR="$(mktemp -d)"
trap 'az logout >/dev/null 2>&1 || true; rm -rf "$AZURE_CONFIG_DIR"' EXIT

echo "==> Signing in to Azure"
az login --service-principal --username "$AZURE_CLIENT_ID" --password "$AZURE_CLIENT_SECRET" \
  --tenant "$AZURE_TENANT_ID" --output none

# The script the VM runs: the settings of this deployment, then vm-deploy.sh.
REMOTE="$AZURE_CONFIG_DIR/remote.sh"
{
  echo '#!/bin/bash'
  printf 'export REGISTRY=%q IMAGE_TAG=%q\n' "$REGISTRY" "$IMAGE_TAG"
  echo "COMPOSE_B64=$(base64 -w0 "$SCRIPTS_DIR/../../docker-compose.prod.yml")"
  cat "$SCRIPTS_DIR/vm-deploy.sh"
} > "$REMOTE"

echo "==> $VM: deploying $REGISTRY/food-delivery-backend|frontend:$IMAGE_TAG"
OUTPUT="$(az vm run-command invoke --resource-group "$RESOURCE_GROUP" --name "$VM" \
  --command-id RunShellScript --scripts "@$REMOTE" \
  --query 'value[0].message' --output tsv --only-show-errors)"
echo "$OUTPUT"

# Azure reports success even when the script on the VM fails, so check its last line.
if ! grep -qx "DEPLOYED $IMAGE_TAG" <<<"$OUTPUT"; then
  echo "The deployment on the VM failed, see the output above."
  exit 1
fi

URL="https://$(az network public-ip show --name "pip-${PROJECT}" --resource-group "$RESOURCE_GROUP" \
  --query dnsSettings.fqdn --output tsv)"
echo "$URL" > site-url.txt
echo "Deployed $IMAGE_TAG: $URL"
