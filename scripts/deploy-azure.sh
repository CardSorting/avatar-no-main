#!/usr/bin/env bash
set -euo pipefail

# =========================================================================
# Azure Container Apps deploy script for GALX
#
# Prerequisites:
#   - Azure CLI (az) installed and logged in (az login)
#   - Docker installed
#   - An Azure Container Registry (ACR) provisioned
#   - An Azure Database for PostgreSQL (Flexible Server) provisioned
#   - A Google OAuth client ID/secret (for Auth.js)
#
# Required env vars (set in .env or export before running):
#   AZURE_RESOURCE_GROUP   — e.g. rg-galx-prod
#   AZURE_ACR_NAME         — e.g. galxacr
#   AZURE_ACR_LOGIN_SERVER — e.g. galxacr.azurecr.io
#   AZURE_CONTAINER_APP    — e.g. galx-web
#   AZURE_LOCATION         — e.g. eastus
#   AZURE_ENVIRONMENT      — e.g. galx-prod-env
#
# App secrets (set as Container App secrets, not env vars):
#   OPENROUTER_API_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET,
#   DATABASE_URL or PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE,
#   SECRET_KEY_BASE, B2_* (if used), STRIPE_* (if used)
# =========================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

# Load .env if present
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

: "${AZURE_RESOURCE_GROUP:?Set AZURE_RESOURCE_GROUP in .env}"
: "${AZURE_ACR_NAME:?Set AZURE_ACR_NAME in .env}"
: "${AZURE_ACR_LOGIN_SERVER:?Set AZURE_ACR_LOGIN_SERVER in .env}"
: "${AZURE_CONTAINER_APP:?Set AZURE_CONTAINER_APP in .env}"
: "${AZURE_LOCATION:?Set AZURE_LOCATION in .env}"
: "${AZURE_ENVIRONMENT:?Set AZURE_ENVIRONMENT in .env}"

IMAGE_TAG="${AZURE_ACR_LOGIN_SERVER}/${AZURE_CONTAINER_APP}:${GITHUB_SHA:-$(date +%Y%m%d%H%M%S)}"
IMAGE_LATEST="${AZURE_ACR_LOGIN_SERVER}/${AZURE_CONTAINER_APP}:latest"

echo "==> Building Docker image..."
docker build -t "$IMAGE_TAG" -t "$IMAGE_LATEST" .

echo "==> Logging into ACR..."
az acr login --name "$AZURE_ACR_NAME"

echo "==> Pushing image to ACR..."
docker push "$IMAGE_TAG"
docker push "$IMAGE_LATEST"

echo "==> Updating Container App..."
az containerapp update \
  --name "$AZURE_CONTAINER_APP" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --image "$IMAGE_LATEST"

echo ""
echo "Deploy complete."
echo "Image: $IMAGE_TAG"
echo "Check status: az containerapp show --name $AZURE_CONTAINER_APP --resource-group $AZURE_RESOURCE_GROUP --query properties.latestRevisionName -o tsv"
