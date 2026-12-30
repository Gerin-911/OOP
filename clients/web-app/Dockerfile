# Stage 1: Install dependencies and build Next.js app in pnpm monorepo
FROM node:24-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.15.1 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY web-app/package.json ./web-app/package.json

RUN pnpm install --frozen-lockfile

COPY packages/shared ./packages/shared
COPY web-app ./web-app

ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}

RUN pnpm --filter web-app build

# Stage 2: Minimal production runtime
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/web-app/package.json ./web-app/package.json
COPY --from=builder /app/web-app/node_modules ./web-app/node_modules
COPY --from=builder /app/web-app/public ./web-app/public
COPY --from=builder --chown=nextjs:nodejs /app/web-app/.next ./web-app/.next

USER nextjs

EXPOSE 3000

CMD ["node", "web-app/node_modules/next/dist/bin/next", "start", "web-app", "-p", "3000", "-H", "0.0.0.0"]
