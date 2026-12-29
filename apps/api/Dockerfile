# EventFlow API & Worker Dockerfile
# Build from monorepo root: docker build -f apps/api/Dockerfile .

# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm ci --workspace=@eventflow/shared --workspace=@eventflow/api --include-workspace-root

# Copy source and OpenAPI spec
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
COPY docs/openapi.yaml ./docs/openapi.yaml

# Build shared package first, then API
RUN npm run build -w packages/shared && npm run build -w apps/api

# Stage 2: Runtime
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Install production dependencies for workspaces only
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm ci --omit=dev --workspace=@eventflow/shared --workspace=@eventflow/api --include-workspace-root

# Copy built outputs and OpenAPI spec
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/docs/openapi.yaml ./docs/openapi.yaml

# Create non-root user
RUN addgroup --system --gid 1001 eventflow && \
    adduser --system --uid 1001 -G eventflow eventflow
USER eventflow

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:4000/health || exit 1

CMD ["node", "apps/api/dist/index.js"]
