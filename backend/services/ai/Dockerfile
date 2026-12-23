# Build from the backend folder: docker build -f services/ai/Dockerfile .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY services/ai/package*.json ./services/ai/
RUN cd services/ai && npm ci --omit=dev

COPY services/ai ./services/ai
COPY shared ./shared

WORKDIR /app/services/ai
USER node
CMD [ "node","index.js" ]
