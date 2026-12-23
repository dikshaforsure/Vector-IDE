# Build from the backend folder: docker build -f services/terminal/Dockerfile .
# The full image has the compiler that node-pty needs.
FROM node:22
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY services/terminal/package*.json ./services/terminal/
RUN cd services/terminal && npm ci --omit=dev

COPY services/terminal ./services/terminal
COPY shared ./shared

WORKDIR /app/services/terminal
USER node
CMD [ "node","index.js" ]
