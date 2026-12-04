FROM oven/bun:1-alpine AS base

WORKDIR /app

ENV NODE_ENV=production

COPY . .

USER bun

EXPOSE 3000

CMD ["bun", "run", "src/main.ts"]