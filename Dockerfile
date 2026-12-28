# syntax=docker/dockerfile:1

# ==============================================================================
# Stage 1: Build Frontend (Vite + React + Tailwind)
# ==============================================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package manifests & .npmrc (legacy-peer-deps=true)
COPY package.json package-lock.json .npmrc ./
RUN npm ci --legacy-peer-deps

# Copy source required for Vite client build
COPY index.html tsconfig.json vite.config.ts firebase-config.json ./
COPY public ./public
COPY src ./src

ENV NODE_ENV=production
RUN npm run build

# ==============================================================================
# Stage 2: Production Runtime (Express + tsx + PostgreSQL + WebSocket Siaga)
# ==============================================================================
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DISABLE_CLOUDFLARED=true

# Copy package manifests and install production runtime dependencies
# Note: tsx & drizzle-kit are listed in dependencies for runtime & schema push
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --legacy-peer-deps && npm cache clean --force

# Copy built frontend & backend server code
COPY --from=builder /app/dist ./dist
COPY server.ts tsconfig.json firebase-config.json ./
COPY src/server ./src/server
COPY src/db ./src/db
COPY src/middleware ./src/middleware
COPY src/lib ./src/lib

# Ensure persistent data directory exists and is writable by non-root node user
RUN mkdir -p /app/data/uploads /app/data/android-releases && chown -R node:node /app/data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/health || exit 1

CMD ["npx", "tsx", "server.ts"]
