# syntax=docker/dockerfile:1

FROM node:26-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
WORKDIR /app
RUN npm install -g pnpm

# ─── 构建阶段：安装全量依赖、生成 Prisma Client 并用 tsup 打包 ───
FROM base AS builder
ARG GIT_COMMIT_SHA=docker
ENV GIT_COMMIT_SHA=${GIT_COMMIT_SHA}

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json tsup.config.ts prisma.config.ts i18n.json ./
COPY prisma ./prisma
COPY src ./src

# prisma generate 会读取 prisma.config.ts 中的 env('APP_DATABASE_URL')，构建期仅提供占位值，不会写入运行镜像
RUN APP_DATABASE_URL="postgresql://build:build@localhost:5432/build" pnpm build

# ─── 运行阶段：仅保留生产依赖与构建产物 ───
FROM base AS runner
ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts

# 预创建挂载点目录（宿主机可通过 volume 挂载 ./assets 与 ./keys）
RUN mkdir -p /app/assets/view /app/keys

EXPOSE 3005

CMD ["node", "dist/app.js"]
