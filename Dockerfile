FROM golang:1.25-bookworm AS auth
WORKDIR /src
COPY auth/ ./
RUN go test ./... && CGO_ENABLED=0 go build -trimpath -o /auth-service .

FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY *.mjs ./
COPY public/ ./public/
COPY world/ ./world/
COPY --from=auth /auth-service ./
ENV IGROLAB_HOST=0.0.0.0 IGROLAB_DATA_DIR=/var/data NODE_ENV=production
CMD ["node","server.mjs"]
