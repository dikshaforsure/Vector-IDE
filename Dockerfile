# One image with the frontend, gateway and services (no terminal). Used by render.yaml.
FROM node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
# Public Firebase web key, not a secret. Render passes it in as a build argument.
ARG VITE_FIREBASE_API_KEY
RUN test -n "$VITE_FIREBASE_API_KEY" || (echo "VITE_FIREBASE_API_KEY is not set" && exit 1)
RUN npm run build

FROM node:22-slim AS backend
WORKDIR /app/backend
COPY backend/package*.json ./
COPY backend/gateway/package*.json ./gateway/
COPY backend/services/auth/package*.json ./services/auth/
COPY backend/services/project/package*.json ./services/project/
COPY backend/services/file/package*.json ./services/file/
COPY backend/services/ai/package*.json ./services/ai/
COPY backend/services/payment/package*.json ./services/payment/
RUN for dir in . gateway services/*; do (cd "$dir" && npm ci --no-audit --no-fund) || exit 1; done
COPY backend ./
RUN node build.js

FROM node:22-slim
WORKDIR /app/backend
COPY backend/start-all.js backend/package.json ./
COPY --from=backend /app/backend/dist ./dist
COPY --from=frontend /app/frontend/dist /app/frontend/dist
RUN mkdir /app/cache && chown node /app/cache
USER node
ENV NODE_ENV=production NODE_COMPILE_CACHE=/app/cache
# Placeholder settings: this only loads the code once so that later starts are faster.
RUN MONGODB_URI=mongodb://127.0.0.1:1 REDIS_URL=redis://127.0.0.1:1 OPENROUTER_API_KEY=x RAZORPAY_KEY_ID=x RAZORPAY_KEY_SECRET=x \
    node start-all.js --warmup
EXPOSE 10000
CMD ["node", "start-all.js"]
