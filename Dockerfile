# Azure Container Apps — GALX Next.js production image
# Build: docker build --build-arg NEXTAUTH_SECRET=xxx -t galx-web .
# Run:   docker run -p 8080:8080 --env-file .env galx-web

FROM node:22-slim AS base

# ---- Dependencies ----
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# ---- Builder ----
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXTAUTH_SECRET=build-secret-placeholder
ENV NEXTAUTH_SECRET=$NEXTAUTH_SECRET
RUN npm run build

# ---- Runner ----
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080

# Non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Standalone output already includes node_modules (pruned by Next.js)
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Collection catalog (gacha content)
COPY --from=builder --chown=nextjs:nodejs /app/collection ./collection

USER nextjs
EXPOSE 8080

CMD ["node", "server.js"]