#!/usr/bin/env bash
# Clean-room check: wipe all data, rebuild every image, start the platform, then run the API regression.
cd "$(dirname "$0")"
sed -i 's/\r$//' *.sh
bash up.sh 2>&1 | tail -25
# give Keycloak, Eureka and the gateway time to settle on a cold start
for i in $(seq 1 100); do
  n=$(curl -s -H 'Accept: application/json' localhost:8761/eureka/apps | grep -o '"name":"[A-Z-]*"' | sort -u | wc -l)
  [ "$n" -ge 7 ] && curl -s localhost:8180/realms/medilink >/dev/null && break
  sleep 5
done
bash regression.sh
