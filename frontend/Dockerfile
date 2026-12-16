# syntax=docker/dockerfile:1

# ---------------------------------------------------------------
# Stage 1 — Build the React SPA
# ---------------------------------------------------------------
FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --no-audit --no-fund

COPY . .

RUN npm run build

# ---------------------------------------------------------------
# Stage 2 — Nginx: static SPA + reverse proxy to PHP-FPM
# ---------------------------------------------------------------
FROM nginx:stable-alpine AS runtime

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
