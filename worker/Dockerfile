FROM node:10-alpine
WORKDIR /app
COPY ./package.json ./
RUN npm install --only=production && npm cache clean --force
COPY ./ ./
USER node
CMD ["npm", "run", "start"]
