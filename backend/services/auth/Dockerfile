# Build from the backend folder: docker build -f services/auth/Dockerfile .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY services/auth/package*.json ./services/auth/
RUN cd services/auth && npm ci --omit=dev

COPY services/auth ./services/auth
COPY shared ./shared

WORKDIR /app/services/auth
USER node
CMD [ "node","index.js" ]
