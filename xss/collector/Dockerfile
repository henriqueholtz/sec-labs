FROM node:22-bookworm-slim

WORKDIR /collector
COPY package*.json ./
RUN npm install --omit=dev
COPY --chown=node:node collector.js ./
RUN mkdir -p /data && chown -R node:node /data /collector
USER node
EXPOSE 9000
CMD ["node", "collector.js"]
