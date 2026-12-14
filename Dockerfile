# syntax=docker/dockerfile:1
# Production image: the Angular build served by scripts/serve-prod.mjs, which also proxies /api
# and /actuator/health to API_URL (same origin for the browser) and sends the security headers.
#   docker build -t pharmacy-core-web . && docker run -p 4300:4300 -e API_URL=http://host.docker.internal:8080 pharmacy-core-web

# ---- build ----
FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS build
WORKDIR /src
COPY package.json package-lock.json ./
# Exactly the locked versions (checked to install on Linux; base images pinned by digest, kept
# current by Dependabot).
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- runtime ----
FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e
WORKDIR /app
COPY --from=build /src/dist/pharmacy-core-web/browser ./dist/pharmacy-core-web/browser
COPY --from=build /src/scripts/serve-prod.mjs ./scripts/serve-prod.mjs
# The server needs only node: npm, npx and corepack (and their bundled packages, which the image
# scan flags) are removed from the runtime image.
# The base image is pinned; its Alpine packages are brought up to date at build time, so a fix
# published after the pin (busybox, openssl, ...) reaches the image without a new base image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
 && apk upgrade --no-cache
USER node
ENV PORT=4300 API_URL=http://localhost:8080
EXPOSE 4300
CMD ["node", "scripts/serve-prod.mjs"]
