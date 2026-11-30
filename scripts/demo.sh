#!/usr/bin/env bash
# MediLink demo scenario, end to end, against the running platform (README "Demo scenario" + resilience checks).
#   MODE=gateway (default): every API call goes through the API Gateway http://localhost:8080
#   MODE=direct           : every API call goes straight to the service ports 8081..8086
# Run from anywhere (Docker runs in WSL):  bash scripts/demo.sh      or      MODE=direct bash scripts/demo.sh
#   SKIP_RESILIENCE=1: skip section 6 (no container is stopped) and exit after the summary.
# Use fresh volumes for a clean run: bash scripts/up.sh first (down -v, then up -d --build).
set -u
MODE=${MODE:-gateway}
GATEWAY=${GATEWAY:-http://localhost:8080}
KC=${KEYCLOAK_URL:-http://localhost:8180}/realms/medilink/protocol/openid-connect/token
EUREKA=${EUREKA:-http://localhost:8761}

# Health / readiness always uses the published service ports (actuator is not routed by the gateway).
HU=http://localhost:8081 HR=http://localhost:8082 HA=http://localhost:8083 HS=http://localhost:8084
HDN=http://localhost:8085 HM=http://localhost:8086
case "$MODE" in
  gateway) U=$GATEWAY R=$GATEWAY A=$GATEWAY S=$GATEWAY DN=$GATEWAY M=$GATEWAY ;;
  direct)  U=$HU R=$HR A=$HA S=$HS DN=$HDN M=$HM ;;
  *) echo "MODE must be gateway or direct (got '$MODE')"; exit 2 ;;
esac

RID=demo-o-neg-charles-nicolle
TOMORROW=$(date -d tomorrow +%F)
PASS=0; FAIL=0

# The resilience section stops/starts containers by compose service name: run compose from the platform root,
# with the local override when it is there (sibling medlink-* folders), so the project and services resolve.
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
if [ -z "${COMPOSE_FILES:-}" ]; then
  COMPOSE_FILES="-f docker-compose.yml"
  [ -f docker-compose.local.yml ] && COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.local.yml"
fi
dc() { docker compose $COMPOSE_FILES "$@"; }

token() { curl -s -X POST "$KC" -d grant_type=password -d client_id=medilink-frontend \
  -d username="$1" -d password="$1" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p'; }
ok()   { echo "PASS  $1"; PASS=$((PASS+1)); }
ko()   { echo "FAIL  $1"; echo "      -> $2" | cut -c1-400; FAIL=$((FAIL+1)); }
expect() { # name expected-code expected-substring curl-args...
  local name=$1 code=$2 sub=$3; shift 3
  local out; out=$(curl -s -w $'\n%{http_code}' "$@"); local got=${out##*$'\n'} body=${out%$'\n'*}
  if [ "$got" = "$code" ] && { [ -z "$sub" ] || grep -q -- "$sub" <<<"$body"; }; then ok "$name ($got)"; LAST=$body
  else ko "$name: expected $code '$sub', got $got" "$body"; LAST=$body; fi; }
wait_up() { for i in $(seq 1 120); do curl -s "$1/actuator/health" | grep -q UP && return 0; sleep 2; done; echo "timeout $1"; }
wait_registered() { for i in $(seq 1 60); do curl -s -H 'Accept: application/json' $EUREKA/eureka/apps/$1 | grep -q '"UP"' && return 0; sleep 3; done; }
wait_all_registered() { for i in $(seq 1 120); do
  local n
  n=$(curl -s -H 'Accept: application/json' $EUREKA/eureka/apps | grep -o '"name":"[A-Z-]*-SERVICE"' | sort -u | wc -l)
  [ "$n" -ge 6 ] && return 0
  sleep 3
done; echo "timeout waiting for Eureka registrations"; }
wait_routed() { # token url: wait until the gateway routes the call (no 404/502/503 while its Eureka cache warms up)
  for i in $(seq 1 60); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' -H "$1" "$2")" = 200 ] && return 0; sleep 3
  done; echo "timeout routing $2"; }

echo "== mode: $MODE (API base: $R)"
echo "== waiting for the stack"
for s in $HU $HR $HA $HM $HS $HDN; do wait_up $s; done
for app in USER-SERVICE REQUEST-SERVICE MATCHING-SERVICE APPOINTMENT-SERVICE STOCK-SERVICE DONATION-SERVICE; do wait_registered $app; done
wait_all_registered
until [ -n "$(token admin)" ]; do sleep 2; done
H="Authorization: Bearer $(token hospital)"; D="Authorization: Bearer $(token donor)"
AD="Authorization: Bearer $(token admin)"; J='Content-Type: application/json'
if [ "$MODE" = gateway ]; then
  wait_up $GATEWAY; wait_registered API-GATEWAY
  wait_routed "$H" $U/api/users/me;               wait_routed "$H" $R/api/requests/urgent
  wait_routed "$D" $A/api/appointments/donor/5;   wait_routed "$H" $S/api/stocks/site/2
  wait_routed "$H" $DN/api/donations/donor/5/eligibility; wait_routed "$D" $M/api/matching/donor/5/alerts
fi

echo "== 0. all services registered in Eureka"
n=$(curl -s -H 'Accept: application/json' $EUREKA/eureka/apps | grep -o '"name":"[A-Z-]*-SERVICE"' | sort -u | wc -l)
[ "$n" -ge 6 ] && ok "eureka lists $n services" || ko "eureka lists $n services" ""
if [ "$MODE" = gateway ]; then
  expect "gateway: no token is refused" 401 "" $GATEWAY/api/users/me
  expect "gateway: swagger UI is open" 200 "" -L $GATEWAY/swagger-ui.html
  expect "gateway: request-service docs through the gateway" 200 '"openapi"' $GATEWAY/request-service/v3/api-docs
  expect "gateway: platform health (admin)" 200 '"service"' -H "$AD" $GATEWAY/api/platform/health
  ups=$(grep -o '"status":"UP"' <<<"$LAST" | wc -l)
  [ "$ups" -ge 6 ] && ok "gateway sees $ups services UP" || ko "gateway health" "$LAST"
fi

echo "== 1. Need: hospital publishes an urgent O- request (Request -> User check)"
expect "no token is refused" 401 "" $R/api/requests/urgent
expect "urgent list has the demo O- need" 200 "$RID" -H "$H" $R/api/requests/urgent
expect "new request for site 2 is OPEN with hospital position" 201 '"status":"OPEN"' -X POST -H "$H" -H "$J" \
  -d '{"siteId":2,"bloodGroup":"O-","quantity":2,"urgency":"HIGH","notes":"e2e"}' $R/api/requests
expect "request for unknown site is refused" 400 "" -X POST -H "$H" -H "$J" \
  -d '{"siteId":999,"bloodGroup":"O-","quantity":1,"urgency":"NORMAL"}' $R/api/requests

echo "== 2. Alert: Matching finds compatible, eligible donors, nearest first"
expect "matching runs" 200 '"alertsSent":3' -X POST -H "$H" "$M/api/matching/$RID"
order=$(grep -o '"donorId":[0-9]*' <<<"$LAST" | cut -d: -f2 | tr '\n' ' ')
[ "$order" = "5 7 15 " ] && ok "ranking = Amira(5) Sarra(7) Sami(15); Youssef(6) not eligible" || ko "ranking" "$order"
expect "re-running does not duplicate alerts" 200 '"alertsSent":0' -X POST -H "$H" "$M/api/matching/$RID"
expect "donor 5 sees one alert for the need" 200 "$RID" -H "$D" $M/api/matching/donor/5/alerts
[ "$(grep -o "\"requestId\":\"$RID\"" <<<"$LAST" | wc -l)" = 1 ] && ok "exactly one alert" || ko "exactly one alert" "$LAST"

echo "== 3. Appointment: the notified donor books a slot (Appointment -> Matching)"
expect "slots for tomorrow" 200 '"remaining"' -H "$D" "$A/api/appointments/site/2/slots?date=$TOMORROW"
expect "donor 5 books 10:00" 201 '"status":"BOOKED"' -X POST -H "$D" -H "$J" \
  -d "{\"donorId\":5,\"requestId\":\"$RID\",\"siteId\":2,\"slotStart\":\"${TOMORROW}T10:00:00\"}" $A/api/appointments
APPT=$(grep -o '"id":[0-9]*' <<<"$LAST" | head -1 | cut -d: -f2)
expect "donor 5 cannot book twice for the same need" 409 "" -X POST -H "$D" -H "$J" \
  -d "{\"donorId\":5,\"requestId\":\"$RID\",\"siteId\":2,\"slotStart\":\"${TOMORROW}T11:00:00\"}" $A/api/appointments
expect "donor cannot book for another donor (ownership)" 403 "own donor profile" -X POST -H "$D" -H "$J" \
  -d "{\"donorId\":7,\"requestId\":\"$RID\",\"siteId\":2,\"slotStart\":\"${TOMORROW}T10:30:00\"}" $A/api/appointments
expect "donor 6 (not notified) is refused" 409 "not notified" -X POST -H "$AD" -H "$J" \
  -d "{\"donorId\":6,\"requestId\":\"$RID\",\"siteId\":2,\"slotStart\":\"${TOMORROW}T10:00:00\"}" $A/api/appointments
expect "donor's appointments list it" 200 '"BOOKED"' -H "$D" $A/api/appointments/donor/5

echo "== 4. Donation: recorded, donor eligibility updated (Donation -> Stock)"
expect "donor cannot complete" 403 "" -X PATCH -H "$D" $A/api/appointments/$APPT/complete
expect "hospital completes the appointment" 200 '"COMPLETED"' -X PATCH -H "$H" $A/api/appointments/$APPT/complete
stock_o_neg() { curl -s -H "$H" $S/api/stocks/site/2 | grep -o '{[^{}]*"bloodGroup":"O-"[^{}]*}' | grep -o '"quantity":[0-9]*' | head -1 | cut -d: -f2; }
BEFORE=$(stock_o_neg)
expect "hospital records the donation" 201 '"stockUpdated":true' -X POST -H "$H" -H "$J" \
  -d "{\"donorId\":5,\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":1,\"requestId\":\"$RID\",\"appointmentId\":$APPT}" $DN/api/donations
expect "donor 5 is no longer eligible" 200 '"eligible":false' -H "$D" $DN/api/donations/donor/5/eligibility
expect "a second donation inside 56 days is refused" 409 "" -X POST -H "$H" -H "$J" \
  -d '{"donorId":5,"siteId":2,"bloodGroup":"O-","quantity":1}' $DN/api/donations

echo "== 5. Stock: updated automatically"
AFTER=$(stock_o_neg)
[ -n "$BEFORE" ] && [ "$AFTER" = $((BEFORE+1)) ] && ok "O- stock at site 2: $BEFORE -> $AFTER" || ko "O- stock" "$BEFORE -> $AFTER"
expect "re-matching runs after the donation" 200 '"donors"' -X POST -H "$H" "$M/api/matching/$RID"
order=$(grep -o '"donorId":[0-9]*' <<<"$LAST" | cut -d: -f2 | tr '\n' ' ')
[ "$order" = "7 15 " ] && ok "donor 5 (just donated) no longer proposed: $order" || ko "re-match ranking" "$order"

if [ "${SKIP_RESILIENCE:-0}" = 1 ]; then echo "== 6. Resilience skipped (SKIP_RESILIENCE=1)"; echo "----"; echo "[$MODE] $PASS passed, $FAIL failed"; [ "$FAIL" = 0 ]; exit; fi
echo "== 6. Resilience (Resilience4j fallbacks)"
dc stop -t 2 stock-service >/dev/null 2>&1
expect "Stock down -> donation still saved, stock pending" 201 '"stockUpdated":false' -X POST -H "$H" -H "$J" \
  -d '{"donorId":7,"siteId":2,"bloodGroup":"O-","quantity":1}' $DN/api/donations
DID=$(grep -o '"id":"[^"]*"' <<<"$LAST" | head -1 | cut -d'"' -f4)
dc start stock-service >/dev/null 2>&1; wait_up $HS; wait_registered STOCK-SERVICE
for i in $(seq 1 40); do curl -s -H "$H" $DN/api/donations/$DID | grep -q '"stockUpdated":true' && break; sleep 3; done
expect "Stock back -> retry job updated the stock" 200 '"stockUpdated":true' -H "$H" $DN/api/donations/$DID

dc stop -t 2 matching-service >/dev/null 2>&1
expect "Matching down -> booking refused with clear message" 503 "matching service unavailable" -X POST -H "$AD" -H "$J" \
  -d "{\"donorId\":7,\"requestId\":\"$RID\",\"siteId\":2,\"slotStart\":\"${TOMORROW}T12:00:00\"}" $A/api/appointments
dc start matching-service >/dev/null 2>&1

dc stop -t 2 user-service >/dev/null 2>&1
expect "User down -> request saved as TO_VERIFY" 201 '"TO_VERIFY"' -X POST -H "$H" -H "$J" \
  -d '{"siteId":2,"bloodGroup":"A+","quantity":1,"urgency":"NORMAL"}' $R/api/requests
dc start user-service >/dev/null 2>&1
wait_up $HU; wait_registered USER-SERVICE

dc stop -t 2 donation-service >/dev/null 2>&1
wait_up $HM; wait_registered MATCHING-SERVICE
[ "$MODE" = gateway ] && wait_routed "$D" $M/api/matching/donor/5/alerts
expect "Donation down -> no donor proposed, warning" 200 "Donation service unavailable" -X POST -H "$H" "$M/api/matching/$RID"
dc start donation-service >/dev/null 2>&1
wait_up $HDN; wait_registered DONATION-SERVICE

wait_up $HU; wait_registered USER-SERVICE; wait_registered MATCHING-SERVICE
echo "----"; echo "[$MODE] $PASS passed, $FAIL failed"; [ "$FAIL" = 0 ]
