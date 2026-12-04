#!/usr/bin/env bash
# Prints what to enter in Jenkins: Manage Jenkins > Credentials > System >
# Global credentials > Add Credentials. Run from anywhere after terraform apply.
#   bash infra/scripts/jenkins-credentials.sh
set -euo pipefail
cd "$(dirname "$0")/.."

cat <<TEXT
1) Kind: Username with password
   ID:       azure-deploy-sp
   Username: $(terraform output -raw jenkins_azure_client_id)
   Password: $(terraform output -raw jenkins_azure_client_secret)

2) Kind: Secret text
   ID:       azure-tenant-id
   Secret:   $(terraform output -raw azure_tenant_id)

3) Kind: Username with password
   ID:       ghcr-push
   Username: your GitHub username
   Password: a GitHub personal access token (classic) with the write:packages scope
             (GitHub > Settings > Developer settings > Personal access tokens)

The passwords are shown only here: do not paste them into chat, git or screenshots.
TEXT
