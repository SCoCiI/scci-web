# Backend image (SPEC-0003 §11.1). Also used by the one-off `migrate` service and maintenance scripts.
FROM node:24.24.0-alpine3.25 AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @scci/api... \
 && pnpm --filter @scci/api build \
 && pnpm deploy --filter @scci/api --prod --legacy /out \
 && cp -r apps/api/dist apps/api/prisma apps/api/prisma.config.ts apps/api/scripts/migrate.sh /out/

FROM node:24.24.0-alpine3.25
WORKDIR /app
ENV NODE_ENV=production API_PORT=4000
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:4000/api/health || exit 1
CMD ["node", "dist/src/server.js"]
