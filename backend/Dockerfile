FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm install

COPY tsconfig.json ./
COPY src ./src/
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
COPY package*.json ./
RUN npm install --omit=dev && npm install --no-save tsx

COPY --from=builder /app/dist ./dist
COPY src/seed.ts ./src/seed.ts
COPY src/models ./src/models
COPY src/config ./src/config
COPY src/utils ./src/utils

EXPOSE 4000
CMD ["node", "dist/server.js"]
