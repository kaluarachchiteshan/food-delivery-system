#!/usr/bin/env bash
# Installs Ansible into your home folder, then runs the Ansible playbook
# ansible/setup-tools.yml, which installs Terraform and the Azure CLI.
# No sudo needed, so it works on a university lab PC.
#   bash infra/scripts/install-tools.sh
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
BIN_DIR="$HOME/.local/bin"
VENV="$HOME/.local/devops-venv"
mkdir -p "$BIN_DIR"
export PATH="$BIN_DIR:$PATH"

if [ ! -x "$VENV/bin/ansible-playbook" ]; then
  echo "Installing Ansible into $VENV ..."
  rm -rf "$VENV"
  if ! python3 -m venv "$VENV" 2>/dev/null; then
    # Ubuntu without the python3-venv package: use uv, which needs no sudo either.
    echo "python3-venv is missing, using uv instead ..."
    rm -rf "$VENV"
    if ! command -v uv >/dev/null 2>&1; then
      curl -LsSf https://astral.sh/uv/install.sh |
        env UV_INSTALL_DIR="$BIN_DIR" UV_NO_MODIFY_PATH=1 INSTALLER_NO_MODIFY_PATH=1 sh
    fi
    uv venv --seed --python 3.12 "$VENV"
  fi
  "$VENV/bin/python" -m pip install --quiet --upgrade pip
  "$VENV/bin/python" -m pip install --quiet ansible-core
fi

for tool in ansible ansible-playbook; do
  ln -sf "$VENV/bin/$tool" "$BIN_DIR/$tool"
done

cd "$REPO_DIR/ansible"
"$VENV/bin/ansible-playbook" -i inventory.ini setup-tools.yml
