# Build from the backend folder: docker build -f services/payment/Dockerfile .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY services/payment/package*.json ./services/payment/
RUN cd services/payment && npm ci --omit=dev

COPY services/payment ./services/payment
COPY shared ./shared

WORKDIR /app/services/payment
USER node
CMD [ "node","index.js" ]
