#!/usr/bin/env bash
# End-to-end checks against the running dev stack (real PostgreSQL, Keycloak, Eureka).
# Usage: ./smoke-test.sh     (needs curl; jq not required)
set -u
KC=http://localhost:8180/realms/medilink/protocol/openid-connect/token
API=http://localhost:8081/api/users
PASS=0; FAIL=0

token() {
  curl -s -X POST "$KC" -d grant_type=password -d client_id=medilink-frontend \
       -d username="$1" -d password="$1" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p'
}
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "PASS  $1 ($3)"; PASS=$((PASS+1));
  else echo "FAIL  $1: expected $2, got $3"; FAIL=$((FAIL+1)); fi
}
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

echo "Waiting for Keycloak and user-service..."
for i in $(seq 1 90); do
  [ "$(code http://localhost:8180/realms/medilink)" = 200 ] && \
  [ "$(code http://localhost:8081/actuator/health)" = 200 ] && break
  sleep 2
done

ADMIN=$(token admin); HOSP=$(token hospital); DONOR=$(token donor); NEW=$(token newdonor)
check "keycloak issues tokens" yes "$([ -n "$ADMIN" ] && [ -n "$DONOR" ] && [ -n "$NEW" ] && echo yes || echo no)"

check "no token -> 401"            401 "$(code $API/1)"
check "forged token -> 401"        401 "$(code -H "Authorization: Bearer ${DONOR}x" $API/1)"
check "donor GET user -> 200"      200 "$(code -H "Authorization: Bearer $DONOR" $API/1)"
check "donor /me is Amira"         yes "$(curl -s -H "Authorization: Bearer $DONOR" $API/me | grep -q '"email":"amira.trabelsi@example.com"' && echo yes || echo no)"
check "hospital GET donors O-"     200 "$(code -H "Authorization: Bearer $HOSP" "$API/donors?bloodGroups=O-")"
check "hospital site check"        yes "$(curl -s -H "Authorization: Bearer $HOSP" $API/sites/2/exists | grep -q '"exists":true' && echo yes || echo no)"
check "donor list all -> 403"      403 "$(code -H "Authorization: Bearer $DONOR" $API)"
check "admin list donors -> 200"   200 "$(code -H "Authorization: Bearer $ADMIN" "$API?role=DONOR")"
check "donor DELETE -> 403"        403 "$(code -X DELETE -H "Authorization: Bearer $DONOR" $API/14)"
check "donor moves self -> 200"    200 "$(code -X PATCH -H "Authorization: Bearer $DONOR" -H 'Content-Type: application/json' -d '{"latitude":36.81,"longitude":10.18}' $API/5/location)"
check "donor moves other -> 403"   403 "$(code -X PATCH -H "Authorization: Bearer $DONOR" -H 'Content-Type: application/json' -d '{"latitude":36.81,"longitude":10.18}' $API/6/location)"
check "donor creates admin -> 403" 403 "$(code -X POST -H "Authorization: Bearer $DONOR" -H 'Content-Type: application/json' -d '{"firstName":"X","lastName":"Y","email":"evil@example.com","role":"ADMIN"}' $API)"

# New Keycloak user registers his own donor profile -> linked to his token sub
NEWCODE=$(code -X POST -H "Authorization: Bearer $NEW" -H 'Content-Type: application/json' \
  -d '{"firstName":"New","lastName":"Donor","email":"new.donor@example.com","role":"DONOR","bloodGroup":"B-","latitude":36.83,"longitude":10.15}' $API)
check "newdonor registers (201, or 409 on re-run)" yes "$([ "$NEWCODE" = 201 ] || [ "$NEWCODE" = 409 ] && echo yes || echo no)"
check "newdonor /me -> 200"        200 "$(code -H "Authorization: Bearer $NEW" $API/me)"

check "admin DELETE -> 204"        204 "$(code -X DELETE -H "Authorization: Bearer $ADMIN" $API/14)"
check "swagger is public"          200 "$(code http://localhost:8081/swagger-ui/index.html)"
check "registered in Eureka"       yes "$(curl -s http://localhost:8761/eureka/apps/USER-SERVICE | grep -q '<status>UP</status>' && echo yes || echo no)"

echo "----"; echo "$PASS passed, $FAIL failed"; [ "$FAIL" = 0 ]
