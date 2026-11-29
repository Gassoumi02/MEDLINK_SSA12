#!/usr/bin/env bash
# Waits for gateway + services, then runs the role sign-up flow and shows the public live needs summary.
cd "$(dirname "$0")"
for i in $(seq 1 60); do
  curl -s localhost:8080/actuator/health | grep -q UP && curl -s localhost:8082/actuator/health | grep -q UP && break
  sleep 3
done
# Wait until the gateway really routes to user-service (a recreated container has a new IP).
ADMIN=$(curl -s -X POST localhost:8180/realms/medilink/protocol/openid-connect/token -d grant_type=password \
  -d client_id=medilink-frontend -d username=admin -d password=admin | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
for i in $(seq 1 40); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' localhost:8080/api/users/me -H "Authorization: Bearer $ADMIN")" = 200 ] && break
  sleep 3
done
bash role-flow.sh
echo; echo "== public summary (no token)"; curl -s localhost:8080/api/public/needs/summary | head -c 500; echo
