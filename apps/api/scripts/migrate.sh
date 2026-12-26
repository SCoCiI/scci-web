#!/bin/sh
# One-off migration step run by the deploy (SPEC-0003 §11.1): accounts → schema → grants.
set -eu
node dist/scripts/db-setup.js
./node_modules/.bin/prisma migrate deploy
node dist/scripts/db-grant.js
