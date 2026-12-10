# syntax=docker/dockerfile:1

FROM node:20-alpine AS builder

ARG NPM_REGISTRY=https://registry.npmjs.org/
ARG VITE_API_URL=/api/v1
ARG VITE_WS_URL=

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_WS_URL=${VITE_WS_URL}

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/test-utils/package.json packages/test-utils/package.json

RUN npm ci --registry "${NPM_REGISTRY}"

COPY packages/config packages/config
COPY packages/contracts packages/contracts
COPY apps/web apps/web

RUN npm run build -w @tstaff/contracts \
  && npm run build -w @tstaff/web

FROM nginx:1.27-alpine AS runner

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
