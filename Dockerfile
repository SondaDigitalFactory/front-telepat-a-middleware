FROM node:22-alpine
WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY dist ./dist

ENV PORT=3000
ENV SERVICE_URL=http://ms-telepatia-middleware:8080
EXPOSE 3000

USER 1000:1000

CMD ["node", "server.mjs"]
