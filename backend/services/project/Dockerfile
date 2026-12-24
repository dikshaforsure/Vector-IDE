# Build from the backend folder: docker build -f services/project/Dockerfile .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY services/project/package*.json ./services/project/
RUN cd services/project && npm ci --omit=dev

COPY services/project ./services/project
COPY shared ./shared

WORKDIR /app/services/project
USER node
CMD [ "node","index.js" ]
