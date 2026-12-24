# Production image: the API and the built frontend in one container on port 3000.
# Development uses backend/Dockerfile and frontend/Dockerfile through docker-compose.yml.
FROM docker.io/library/node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM docker.io/library/node:24-alpine AS backend
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && rm -rf dist/tests && cp -r src/migrations dist/ && npm prune --omit=dev

FROM docker.io/library/node:24-alpine
WORKDIR /app
ENV NODE_ENV=production STATIC_DIR=/app/public
COPY --from=backend /app/node_modules ./node_modules
COPY --from=backend /app/dist ./dist
COPY --from=frontend /app/dist ./public
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
