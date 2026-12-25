#!/bin/bash
# Runs on the EC2 host via AWS SSM; started by .github/workflows/deploy.yml (SPEC-0002 §7).
# Usage: deploy.sh <full commit SHA>
set -euo pipefail

sha="${1:?commit SHA required}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "invalid SHA" >&2; exit 1; }

region=eu-west-1
dir=/opt/scci
raw="https://raw.githubusercontent.com/SCoCiI/scci-web/${sha}"

cd "$dir"
curl -fsSL "$raw/deploy/docker-compose.yml" -o docker-compose.yml

# Secrets come from SSM Parameter Store, never from the repository (ADR-0005 §5).
token=$(aws ssm get-parameter --region "$region" --name /scci/tunnel-token \
  --with-decryption --query Parameter.Value --output text)
umask 077
printf 'IMAGE_TAG=%s\nTUNNEL_TOKEN=%s\n' "$sha" "$token" > .env

docker compose pull --quiet
docker compose up -d --remove-orphans --wait --wait-timeout 180
docker compose ps

# Remove this project's older images only; other projects on the host are untouched.
for repo in ghcr.io/scocii/scci-web ghcr.io/scocii/scci-nginx; do
  docker images "$repo" --format '{{.Repository}}:{{.Tag}}' | grep -v ":${sha}\$" | xargs -r docker rmi || true
done
echo "deployed ${sha}"
