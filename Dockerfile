# syntax=docker/dockerfile:1
# jofotara-kit CLI without a local Node install.
#   docker run --rm -p 127.0.0.1:8080:8080 ghcr.io/balwahidi/jofotara-kit   (mock server)
#   docker run --rm -i ghcr.io/balwahidi/jofotara-kit validate < invoice.xml

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY src ./src
RUN npm ci --ignore-scripts && npm run build

FROM node:24-alpine
LABEL org.opencontainers.image.title="jofotara-kit" \
      org.opencontainers.image.description="Document builder, safe submission client, XML validator, local mock server and AI agent skill for JoFotara (Jordan ISTD e-invoicing) integrations." \
      org.opencontainers.image.licenses="MIT"
RUN apk add --no-cache tini
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: "prepare" runs tsc, a dev dependency that is not installed here.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY LICENSE ./
WORKDIR /work
USER node
EXPOSE 8080
# tini forwards SIGINT/SIGTERM (node as PID 1 ignores them).
ENTRYPOINT ["/sbin/tini", "--", "node", "/app/dist/cli.js"]
CMD ["serve", "--host", "0.0.0.0", "--port", "8080"]
