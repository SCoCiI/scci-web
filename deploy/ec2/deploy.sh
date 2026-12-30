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
param() {
  aws ssm get-parameter --region "$region" --name "$1" --with-decryption \
    --query Parameter.Value --output text
}
umask 077
{
  printf 'IMAGE_TAG=%s\n' "$sha"
  printf 'TUNNEL_TOKEN=%s\n' "$(param /scci/tunnel-token)"
  printf 'DB_ROOT_PASSWORD=%s\n' "$(param /scci/db-root-password)"
  printf 'DB_MIGRATE_PASSWORD=%s\n' "$(param /scci/db-migrate-password)"
  printf 'DB_APP_PASSWORD=%s\n' "$(param /scci/db-app-password)"
  printf 'BETTER_AUTH_SECRET=%s\n' "$(param /scci/better-auth-secret)"
  printf 'TURNSTILE_SECRET_KEY=%s\n' "$(param /scci/turnstile-secret-key)"
  printf 'SES_ACCESS_KEY_ID=%s\n' "$(param /scci/ses-access-key-id)"
  printf 'SES_SECRET_ACCESS_KEY=%s\n' "$(param /scci/ses-secret-access-key)"
  printf 'REVALIDATE_SECRET=%s\n' "$(param /scci/revalidate-secret)"
  printf 'PREVIEW_SECRET=%s\n' "$(param /scci/preview-secret)"
  printf 'SUBSCRIBER_SECRET=%s\n' "$(param /scci/subscriber-secret)"
  printf 'INCIDENT_SECRET=%s\n' "$(param /scci/incident-secret)"
  printf 'SES_FEEDBACK_QUEUE_URL=%s\n' "$(param /scci/ses-feedback-queue-url)"
  printf 'R2_ACCOUNT_ID=%s\n' "$(param /scci/r2-account-id)"
  printf 'R2_ACCESS_KEY_ID=%s\n' "$(param /scci/r2-access-key-id)"
  printf 'R2_SECRET_ACCESS_KEY=%s\n' "$(param /scci/r2-secret-access-key)"
} > .env

docker compose pull --quiet
# Database first, then migrations, then the rest (SPEC-0003 §11.1).
docker compose up -d --wait --wait-timeout 180 mysql
docker compose run --rm migrate
docker compose up -d --remove-orphans --wait --wait-timeout 180
docker compose ps

# Pages were generated at build time without the API, i.e. with every feature flag off.
# Regenerate them with the real flag states (SPEC-0005 §6.4).
docker compose exec -T web sh -c 'wget -q -O /dev/null --header "x-revalidate-secret: $REVALIDATE_SECRET" \
  --header "content-type: application/json" --post-data "{\"scope\":\"all\"}" http://127.0.0.1:3000/internal/revalidate' \
  || echo "warning: could not refresh pages after deploy"

# Remove this site's older images.
for repo in ghcr.io/scocii/scci-web ghcr.io/scocii/scci-api ghcr.io/scocii/scci-nginx; do
  docker images "$repo" --format '{{.Repository}}:{{.Tag}}' | grep -v ":${sha}\$" | xargs -r docker rmi || true
done
echo "deployed ${sha}"
