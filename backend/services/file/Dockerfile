# Build from the backend folder: docker build -f services/file/Dockerfile .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY services/file/package*.json ./services/file/
RUN cd services/file && npm ci --omit=dev

COPY services/file ./services/file
COPY shared ./shared

WORKDIR /app/services/file
USER node
CMD [ "node","index.js" ]
