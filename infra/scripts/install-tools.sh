#!/usr/bin/env bash
# Installs Terraform and the Azure CLI into your home folder. No sudo needed,
# so it works on a university lab PC.
#   bash infra/scripts/install-tools.sh
set -euo pipefail

TF_VERSION="${TF_VERSION:-1.10.5}"
BIN_DIR="$HOME/.local/bin"
AZ_VENV="$HOME/.local/azure-cli-venv"
mkdir -p "$BIN_DIR"

case "$(uname -m)" in
  x86_64)  ARCH=amd64 ;;
  aarch64) ARCH=arm64 ;;
  *) echo "Unsupported CPU: $(uname -m)"; exit 1 ;;
esac

# ---------------------------------------------------------------- Terraform
if command -v terraform >/dev/null 2>&1 || [ -x "$BIN_DIR/terraform" ]; then
  echo "Terraform already installed."
else
  echo "Installing Terraform $TF_VERSION ..."
  tmp="$(mktemp -d)"
  base="https://releases.hashicorp.com/terraform/${TF_VERSION}"
  zip="terraform_${TF_VERSION}_linux_${ARCH}.zip"
  curl -fsSL -o "$tmp/$zip" "$base/$zip"
  curl -fsSL -o "$tmp/SHA256SUMS" "$base/terraform_${TF_VERSION}_SHA256SUMS"
  (cd "$tmp" && grep " $zip\$" SHA256SUMS | sha256sum -c -)
  # python3 is always on Ubuntu; unzip is not always installed.
  python3 -m zipfile -e "$tmp/$zip" "$tmp/out"
  install -m 0755 "$tmp/out/terraform" "$BIN_DIR/terraform"
  rm -rf "$tmp"
fi

# ---------------------------------------------------------------- Azure CLI
if command -v az >/dev/null 2>&1 || [ -x "$BIN_DIR/az" ]; then
  echo "Azure CLI already installed."
elif python3 -m venv "$AZ_VENV" 2>/dev/null; then
  echo "Installing Azure CLI into $AZ_VENV (takes a few minutes) ..."
  "$AZ_VENV/bin/pip" install --quiet --upgrade pip
  "$AZ_VENV/bin/pip" install --quiet azure-cli
  ln -sf "$AZ_VENV/bin/az" "$BIN_DIR/az"
else
  # Ubuntu without the python3-venv package: use uv, which needs no sudo either.
  echo "python3-venv is missing, installing Azure CLI with uv ..."
  rm -rf "$AZ_VENV"
  if ! command -v uv >/dev/null 2>&1 && [ ! -x "$BIN_DIR/uv" ]; then
    curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$BIN_DIR" UV_NO_MODIFY_PATH=1 INSTALLER_NO_MODIFY_PATH=1 sh
  fi
  UV="$(command -v uv || echo "$BIN_DIR/uv")"
  "$UV" tool install --python 3.12 azure-cli
  "$UV" tool update-shell >/dev/null 2>&1 || true
fi

# ---------------------------------------------------------------- PATH
if ! grep -q 'HOME/.local/bin' "$HOME/.bashrc" 2>/dev/null; then
  echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$HOME/.bashrc"
fi
export PATH="$BIN_DIR:$PATH"

echo
terraform -version | head -1
az version --query '"azure-cli"' -o tsv | sed 's/^/azure-cli /'
echo
echo "Done. Open a new terminal (or run: source ~/.bashrc), then: az login --use-device-code"
