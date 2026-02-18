FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable pnpm

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY mcp-servers/homerun/package.json ./mcp-servers/homerun/
RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY mcp-servers/homerun ./mcp-servers/homerun
RUN pnpm --filter @softcery/mcp-homerun build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable pnpm

COPY --from=builder /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/package.json ./
COPY --from=builder /app/mcp-servers/homerun/package.json ./mcp-servers/homerun/
RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/mcp-servers/homerun/dist ./mcp-servers/homerun/dist

EXPOSE 8080
CMD ["node", "mcp-servers/homerun/dist/index.js"]
