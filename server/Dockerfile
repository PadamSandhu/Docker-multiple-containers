FROM node:10-alpine
WORKDIR /app
COPY ./package.json ./
RUN npm install --only=production && npm cache clean --force
COPY ./ ./
EXPOSE 5000
USER node
CMD ["npm", "run", "start"]
