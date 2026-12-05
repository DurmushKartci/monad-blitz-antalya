FROM node:22-alpine AS dependencies
WORKDIR /app/apps/api
COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY apps/api/ /app/apps/api/
COPY packages/shared/ /app/packages/shared/
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=4100
WORKDIR /app/apps/api
COPY --from=build --chown=node:node /app/apps/api/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/packages/shared/abi /app/packages/shared/abi
USER node
EXPOSE 4100
CMD ["node", "dist/apps/api/src/main.js"]
