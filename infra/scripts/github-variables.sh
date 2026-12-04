#!/usr/bin/env bash
# Prints the GitHub repository variables the CD workflow needs, from the
# Terraform outputs. Add each one in GitHub: Settings > Secrets and variables >
# Actions > Variables tab > New repository variable.
# If you have the GitHub CLI (gh), you can run the printed commands instead.
#   bash infra/scripts/github-variables.sh
set -euo pipefail
cd "$(dirname "$0")/.."

terraform output -json github_actions_variables |
  python3 -c '
import json, sys
values = json.load(sys.stdin)
width = max(len(k) for k in values)
print("Name".ljust(width), " Value")
for name, value in values.items():
    print(name.ljust(width), "", value)
print()
print("# With the GitHub CLI:")
for name, value in values.items():
    print(f"gh variable set {name} --body \"{value}\"")
'
