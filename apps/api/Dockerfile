# syntax=docker/dockerfile:1

FROM node:20-bookworm-slim AS builder

ARG NPM_REGISTRY=https://registry.npmjs.org/

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm config set registry "${NPM_REGISTRY}" \
  && npm install -g pnpm@9.15.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/test-utils/package.json packages/test-utils/package.json

RUN pnpm config set registry "${NPM_REGISTRY}" \
  && pnpm install --frozen-lockfile

COPY packages/config packages/config
COPY packages/contracts packages/contracts
COPY packages/database packages/database
COPY apps/api apps/api

RUN pnpm --filter @tstaff/contracts build \
  && pnpm --filter @tstaff/database prisma:generate \
  && pnpm --filter @tstaff/database build \
  && pnpm --filter @tstaff/api build

FROM node:20-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder /app/node_modules ./node_modules

COPY --from=builder /app/packages/contracts/package.json ./packages/contracts/package.json
COPY --from=builder /app/packages/contracts/dist ./packages/contracts/dist

COPY --from=builder /app/packages/database/package.json ./packages/database/package.json
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/database/prisma ./packages/database/prisma
COPY --from=builder /app/packages/database/node_modules ./packages/database/node_modules

COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY scripts/bootstrap-release.mjs ./scripts/bootstrap-release.mjs

EXPOSE 4000

CMD ["node", "apps/api/dist/main.js"]
