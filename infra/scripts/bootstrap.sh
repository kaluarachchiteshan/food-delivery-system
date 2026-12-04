#!/usr/bin/env bash
# One-time setup, run once per subscription after "az login":
#   1. registers the Azure resource providers this project uses
#   2. creates a storage account for the Terraform state
#   3. writes infra/backend.hcl for "terraform init"
#
#   bash infra/scripts/bootstrap.sh            (region defaults to southeastasia)
#   LOCATION=centralindia bash infra/scripts/bootstrap.sh
set -euo pipefail

LOCATION="${LOCATION:-southeastasia}"
STATE_RG="${STATE_RG:-rg-tfstate}"
INFRA_DIR="$(cd "$(dirname "$0")/.." && pwd)"

az account show --query "{subscription:name, user:user.name}" -o table \
  || { echo "Run: az login --use-device-code"; exit 1; }

echo
echo "Registering resource providers (first time can take a few minutes) ..."
for ns in Microsoft.App Microsoft.ContainerRegistry Microsoft.OperationalInsights \
          Microsoft.ManagedIdentity Microsoft.Storage; do
  az provider register --namespace "$ns" --wait --output none
  echo "  $ns: registered"
done

if [ -f "$INFRA_DIR/backend.hcl" ]; then
  echo
  echo "backend.hcl already exists, keeping the existing state storage:"
  cat "$INFRA_DIR/backend.hcl"
  exit 0
fi

# Storage account names: 3-24 lowercase letters and digits, unique in all of Azure.
SA="tfstate$(python3 -c 'import secrets, string; print("".join(secrets.choice(string.ascii_lowercase + string.digits) for _ in range(10)))')"

echo
echo "Creating Terraform state storage $SA in $LOCATION ..."
az group create --name "$STATE_RG" --location "$LOCATION" --output none
az storage account create --name "$SA" --resource-group "$STATE_RG" --location "$LOCATION" \
  --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 \
  --allow-blob-public-access false --output none
KEY="$(az storage account keys list --account-name "$SA" --resource-group "$STATE_RG" --query '[0].value' -o tsv)"
az storage container create --name tfstate --account-name "$SA" --account-key "$KEY" --output none

cat > "$INFRA_DIR/backend.hcl" <<EOF
resource_group_name  = "$STATE_RG"
storage_account_name = "$SA"
container_name       = "tfstate"
key                  = "food-delivery.tfstate"
EOF

echo
echo "Wrote infra/backend.hcl:"
cat "$INFRA_DIR/backend.hcl"
echo
echo "Keep a copy of the storage account name ($SA): on another PC, put the same"
echo "backend.hcl in infra/ and run terraform init to reach the same state."
