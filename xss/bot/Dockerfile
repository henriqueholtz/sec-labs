FROM mcr.microsoft.com/playwright:v1.56.1-noble

WORKDIR /bot
COPY package*.json ./
RUN npm install --omit=dev
COPY --chown=pwuser:pwuser bot.js ./
USER pwuser
CMD ["node", "bot.js"]
