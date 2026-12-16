#!/usr/bin/env bash
set -euo pipefail

MONGO_HOST="${MONGO_HOST:-127.0.0.1}"
MONGO_PORT="${MONGO_PORT:-27017}"
CONTAINER_NAME="${MONGO_CONTAINER_NAME:-hub-learning-mongo}"
VOLUME_NAME="${MONGO_VOLUME_NAME:-hub_learning_mongo_data}"
IMAGE_NAME="${MONGO_IMAGE:-mongo:7}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

is_port_open() {
  if command -v mongosh >/dev/null 2>&1; then
    mongosh "mongodb://${MONGO_HOST}:${MONGO_PORT}/admin" --quiet --eval "db.adminCommand({ ping: 1 }).ok" >/dev/null 2>&1
    return $?
  fi
  (echo >/dev/tcp/"${MONGO_HOST}"/"${MONGO_PORT}") >/dev/null 2>&1
}

wait_for_mongo() {
  local retries=30
  local count=0
  while [ "${count}" -lt "${retries}" ]; do
    if is_port_open; then
      echo "[MongoDB] Ready on ${MONGO_HOST}:${MONGO_PORT}."
      return 0
    fi
    count=$((count + 1))
    sleep 1
  done
  echo "[MongoDB] Timed out waiting for ${MONGO_HOST}:${MONGO_PORT} to become ready." >&2
  return 1
}

if is_port_open; then
  echo "[MongoDB] Already running and reachable on ${MONGO_HOST}:${MONGO_PORT}."
  exit 0
fi

# Option 1: Native mongod if installed (e.g. Arch AUR mongodb-bin)
if command -v mongod >/dev/null 2>&1; then
  echo "[MongoDB] Native mongod binary detected."
  if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files mongodb.service >/dev/null 2>&1; then
    echo "[MongoDB] Starting systemd mongodb.service..."
    sudo systemctl start mongodb
    wait_for_mongo
    exit 0
  fi

  DATA_DIR="${HOME}/.local/share/hub-learning/mongodb"
  LOG_DIR="${HOME}/.local/state/hub-learning"
  mkdir -p "${DATA_DIR}" "${LOG_DIR}"
  echo "[MongoDB] Launching persistent local mongod with dbpath: ${DATA_DIR}"
  mongod --dbpath "${DATA_DIR}" --bind_ip "${MONGO_HOST}" --port "${MONGO_PORT}" --fork --logpath "${LOG_DIR}/mongod.log"
  wait_for_mongo
  exit 0
fi

# Option 2: Docker (recommended on Arch Linux when native mongod is not installed)
if command -v docker >/dev/null 2>&1; then
  if ! docker info >/dev/null 2>&1; then
    echo "[MongoDB] Docker CLI is installed, but the Docker daemon is not accessible." >&2
    echo "Run on Arch Linux:" >&2
    echo "  sudo systemctl enable --now docker" >&2
    echo "  sudo usermod -aG docker \$USER && newgrp docker" >&2
    exit 1
  fi

  if docker compose version >/dev/null 2>&1 && [ -f "${PROJECT_ROOT}/docker-compose.yml" ]; then
    echo "[MongoDB] Starting persistent MongoDB via 'docker compose'..."
    docker compose -f "${PROJECT_ROOT}/docker-compose.yml" up -d mongodb
  elif command -v docker-compose >/dev/null 2>&1 && [ -f "${PROJECT_ROOT}/docker-compose.yml" ]; then
    echo "[MongoDB] Starting persistent MongoDB via 'docker-compose'..."
    docker-compose -f "${PROJECT_ROOT}/docker-compose.yml" up -d mongodb
  else
    if docker ps -a --format '{{.Names}}' | grep -qx "${CONTAINER_NAME}"; then
      echo "[MongoDB] Starting existing container '${CONTAINER_NAME}'..."
      docker start "${CONTAINER_NAME}" >/dev/null
    else
      echo "[MongoDB] Creating persistent container '${CONTAINER_NAME}' (volume: ${VOLUME_NAME})..."
      docker run -d \
        --name "${CONTAINER_NAME}" \
        --restart unless-stopped \
        -p "${MONGO_HOST}:${MONGO_PORT}:27017" \
        -v "${VOLUME_NAME}:/data/db" \
        "${IMAGE_NAME}" >/dev/null
    fi
  fi

  wait_for_mongo
  exit 0
fi

echo "[MongoDB] Neither native 'mongod' nor 'docker' is available." >&2
echo "Install persistent MongoDB on Arch Linux via Docker (recommended) or AUR:" >&2
echo "  Option A (Docker): sudo pacman -S docker && sudo systemctl enable --now docker" >&2
echo "  Option B (AUR):    yay -S mongodb-bin && sudo systemctl enable --now mongodb" >&2
exit 1
