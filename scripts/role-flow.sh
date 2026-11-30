#!/usr/bin/env bash
# Live API check of role sign-up + admin verification (needs the running platform).
# A fresh hospital account registers, waits as pending, the admin approves, the hospital gets its role
# and can publish a need. Usage: bash scripts/role-flow.sh
set -u
KC=http://localhost:8180; GW=http://localhost:8080; TS=$(date +%s); U="qa-hosp-$TS"
PASS=0; FAIL=0
ok() { echo "PASS  $1"; PASS=$((PASS+1)); }
ko() { echo "FAIL  $1 -> $(echo "$2" | cut -c1-300)"; FAIL=$((FAIL+1)); }
field() { sed -n "s/.*\"$1\":\"\{0,1\}\([^\",}]*\).*/\1/p" | head -1; }
tok() { curl -s -X POST "$KC/realms/medilink/protocol/openid-connect/token" -d grant_type=password \
  -d client_id="$1" -d username="$2" -d password="$3" | field access_token; }
roles() { echo "$1" | cut -d. -f2 | tr '_-' '/+' | base64 -d 2>/dev/null | grep -o '"realm_access":{"roles":\[[^]]*\]'; }

MASTER=$(curl -s -X POST "$KC/realms/master/protocol/openid-connect/token" -d grant_type=password \
  -d client_id=admin-cli -d username=admin -d password=admin | field access_token)
curl -s -o /dev/null -X POST "$KC/admin/realms/medilink/users" -H "Authorization: Bearer $MASTER" -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"enabled\":true,\"email\":\"$U@example.com\",\"emailVerified\":true,\"firstName\":\"Clinique\",\"lastName\":\"Test\",\"credentials\":[{\"type\":\"password\",\"value\":\"Passw0rd!\",\"temporary\":false}]}"
T=$(tok medilink-hospital "$U" 'Passw0rd!')
[ -n "$T" ] && ok "new account signs in through medilink-hospital" || ko "token" ""
roles "$T" | grep -q donor && ok "new account starts with the default donor role" || ko "default role" "$(roles "$T")"

BODY="{\"firstName\":\"Clinique\",\"lastName\":\"Test\",\"email\":\"$U@example.com\",\"phone\":\"+216 71 000 000\",\"role\":\"HOSPITAL\",\"latitude\":36.832,\"longitude\":10.233,\"address\":\"Les Berges du Lac\",\"city\":\"Tunis\",\"siteName\":\"Clinique du Lac $TS\",\"licenseNumber\":\"MS-TN-$TS\"}"
R=$(curl -s -X POST "$GW/api/users/registrations" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d "$BODY")
ID=$(echo "$R" | field id)
echo "$R" | grep -q '"status":"PENDING_VERIFICATION"' && ok "hospital registration is pending (id $ID)" || ko "registration" "$R"
R2=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$GW/api/users/registrations" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d "$BODY")
[ "$R2" = 409 ] && ok "second registration refused (409)" || ko "duplicate" "$R2"

T=$(tok medilink-hospital "$U" 'Passw0rd!')
roles "$T" | grep -q donor && ko "pending site lost the donor role" "$(roles "$T")" || ok "pending site lost the donor role"
C=$(curl -s -o /dev/null -w '%{http_code}' "$GW/api/users/sites/$ID/exists" -H "Authorization: Bearer $T")
E=$(curl -s "$GW/api/users/sites/$ID/exists" -H "Authorization: Bearer $T")
echo "$E" | grep -q '"exists":false' && ok "pending site invisible to Request (site check)" || ko "site check" "$C $E"

A=$(tok medilink-frontend admin admin)
curl -s "$GW/api/users/pending" -H "Authorization: Bearer $A" | grep -q "MS-TN-$TS" && ok "admin sees it in the pending queue" || ko "pending queue" ""
D=$(curl -s -o /dev/null -w '%{http_code}' "$GW/api/users/pending" -H "Authorization: Bearer $T")
[ "$D" = 403 ] && ok "non-admin cannot read the queue (403)" || ko "queue security" "$D"
P=$(curl -s -X POST "$GW/api/users/$ID/approve" -H "Authorization: Bearer $A")
echo "$P" | grep -q '"status":"ACTIVE"' && ok "admin approves -> ACTIVE" || ko "approve" "$P"

T=$(tok medilink-hospital "$U" 'Passw0rd!')
roles "$T" | grep -q hospital && ok "fresh token carries the hospital role" || ko "hospital role" "$(roles "$T")"
roles "$T" | grep -q '"donor"' && ko "approved hospital is not a donor" "$(roles "$T")" || ok "approved hospital is not a donor"
N=$(curl -s -X POST "$GW/api/requests" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' \
  -d "{\"siteId\":$ID,\"bloodGroup\":\"O-\",\"quantity\":1,\"urgency\":\"NORMAL\",\"notes\":\"role-flow check\"}")
echo "$N" | grep -q '"status":"OPEN"' && ok "approved hospital publishes a need (OPEN at its own position)" || ko "publish" "$N"
echo "----"; echo "$PASS passed, $FAIL failed"; [ "$FAIL" = 0 ]
