# syntax=docker/dockerfile:1

FROM node:20-alpine AS builder

ARG NPM_REGISTRY=https://registry.npmjs.org/
ARG VITE_API_URL=/api/v1
ARG VITE_WS_URL=

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_WS_URL=${VITE_WS_URL}

WORKDIR /app

RUN npm config set registry "${NPM_REGISTRY}" \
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
COPY apps/web apps/web

RUN pnpm --filter @tstaff/contracts build \
  && pnpm --filter @tstaff/web build

FROM nginx:1.27-alpine AS runner

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
