# Production image for the public site (SPEC-0002 §3). Built in GitHub Actions, never on the server.
FROM node:24.24.0-alpine3.25 AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
# "staging" shows the test-site banner (ADR-0005 §11). Inlined at build time by next.config.ts,
# so pages rendered at request time show it too.
ARG SCCI_SITE_ENV=
ENV SCCI_SITE_ENV=$SCCI_SITE_ENV
# The commit: preview cookies from an earlier deploy renew Draft Mode (SPEC-0005 §6.3).
ARG SCCI_BUILD_ID=
ENV SCCI_BUILD_ID=$SCCI_BUILD_ID
# Cloudflare Turnstile site key for the back office (public, inlined into the browser bundle).
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
# Self-hosted basemap of the data page in the R2 bucket (public URL, SPEC-0008 §7, §11).
ARG NEXT_PUBLIC_BASEMAP_URL=
ENV NEXT_PUBLIC_BASEMAP_URL=$NEXT_PUBLIC_BASEMAP_URL
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

FROM node:24.24.0-alpine3.25
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/en || exit 1
CMD ["node", "apps/web/server.js"]
