# Stage 1: build the static React bundle
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: serve it with a non-root Nginx (listens on 8080)
FROM nginxinc/nginx-unprivileged:stable-alpine
# The image's entrypoint renders templates/*.template into conf.d/ at startup,
# replacing only variables set in the environment (so $host, $uri stay as-is).
ENV BACKEND_URL=http://backend:5000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
