FROM node:22-alpine AS base

RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json index.ts ./
COPY orion ./orion

RUN npm run build

FROM node:22-alpine AS production

RUN apk add --no-cache tini

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=base /app/dist ./dist

ENV NODE_ENV=production

ENTRYPOINT ["tini", "--"]
CMD ["node", "dist/index.js"]
