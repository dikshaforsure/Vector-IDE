# Build from the backend folder: docker build -f gateway/Dockerfile .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY gateway/package*.json ./gateway/
RUN cd gateway && npm ci --omit=dev

COPY gateway ./gateway
COPY shared ./shared

WORKDIR /app/gateway
USER node
CMD [ "node","index.js" ]
