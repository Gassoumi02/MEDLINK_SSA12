# ---- Build ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# One build for every environment: API / Keycloak URLs come from /env.js at runtime.
RUN npm run build

# ---- Serve ----
FROM nginx:alpine
ENV API_URL=http://localhost:8080 \
    KEYCLOAK_URL=http://localhost:8180 \
    KEYCLOAK_REALM=medilink \
    KEYCLOAK_CLIENT_ID=medilink-frontend \
    KEYCLOAK_HOSPITAL_CLIENT_ID=medilink-hospital \
    KEYCLOAK_PHARMACY_CLIENT_ID=medilink-pharmacy
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
# Scripts in /docker-entrypoint.d run before nginx starts (official image behaviour).
COPY docker/40-medilink-env.sh /docker-entrypoint.d/40-medilink-env.sh
RUN chmod +x /docker-entrypoint.d/40-medilink-env.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/healthz || exit 1
