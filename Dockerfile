# TaskPing over stdio, for local clients and source inspection (e.g. Glama).
# The hosted service uses Streamable HTTP (backend/src/index.ts); this image only exposes the same tools over stdio.
FROM node:24-bookworm

ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    JIAOREN_LOG_LEVEL=error \
    JIAOREN_DB_FILE=/app/data/app.db \
    JIAOREN_VAPID_FILE=/app/data/vapid.json

RUN npm install -g pnpm@10.34.5

WORKDIR /app
COPY backend/package.json backend/pnpm-lock.yaml ./backend/
COPY shared ./shared
RUN cd backend && pnpm install --frozen-lockfile --prod=false

COPY backend ./backend
RUN cd backend && pnpm exec tsc -p tsconfig.json && mkdir -p /app/data

CMD ["node", "backend/dist/backend/src/stdio.js"]
