# Runs on the VM as root. deploy.sh sends it with REGISTRY, IMAGE_TAG and
# COMPOSE_B64 (docker-compose.prod.yml) set above this line.
# Prints "DEPLOYED <tag>" at the end only when the containers are healthy.
set -euo pipefail
cd /opt/crave-club

# On a new VM, wait until cloud-init has installed Docker.
timeout 600 cloud-init status --wait >/dev/null || true
command -v docker >/dev/null || { echo "Docker is not installed: see /var/log/cloud-init-output.log"; exit 1; }

start() { docker compose up --detach --wait --wait-timeout 180 --remove-orphans --quiet-pull 2>&1 | tail -n 20; }

[ -f docker-compose.yml ] && cp docker-compose.yml previous.yml
echo "$COMPOSE_B64" | base64 -d > docker-compose.yml

if ! start; then
  echo "The new version is not healthy. Backend log:"
  docker compose logs --no-color --tail 15 backend | sed -E 's#mongodb(\+srv)?://[^ ]*#<hidden>#g' || true
  if [ -f deployed-tag ] && [ -f previous.yml ]; then
    IMAGE_TAG="$(cat deployed-tag)"
    cp previous.yml docker-compose.yml
    echo "Going back to $IMAGE_TAG"
    start || echo "Could not restart $IMAGE_TAG either."
  fi
  exit 1
fi

echo "$IMAGE_TAG" > deployed-tag
docker compose ps --format '{{.Service}}: {{.Image}} {{.Status}}'
docker image prune --all --force >/dev/null
echo "DEPLOYED $IMAGE_TAG"
