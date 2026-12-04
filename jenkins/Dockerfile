# Jenkins controller with the tools the pipeline needs:
# Node.js 24 for lint/build, and the Docker CLI + Compose plugin to build images
# through the host's Docker engine (mounted socket).
FROM node:24-bookworm-slim AS node

FROM jenkins/jenkins:lts-jdk21

USER root

# Node.js and npm, copied from the official Node image
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Docker CLI with the Buildx (BuildKit) and Compose plugins from Docker's apt repository
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg \
 && install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc \
 && chmod a+r /etc/apt/keyrings/docker.asc \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends docker-ce-cli docker-buildx-plugin docker-compose-plugin \
 && rm -rf /var/lib/apt/lists/*

# Azure CLI (with the Container Apps extension) for the CD pipeline (Jenkinsfile.cd).
# Installed with pip in its own virtualenv, which works on any Debian release.
ENV AZURE_EXTENSION_DIR=/opt/az-extensions
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3-venv \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/azure-cli \
 && /opt/azure-cli/bin/pip install --no-cache-dir azure-cli \
 && ln -s /opt/azure-cli/bin/az /usr/local/bin/az \
 && az extension add --name containerapp --yes --only-show-errors \
 && chmod -R a+rX /opt/az-extensions

USER jenkins

# Plugins are installed at build time so the setup is repeatable
COPY --chown=jenkins:jenkins plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt
