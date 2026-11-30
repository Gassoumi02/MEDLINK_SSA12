#!/usr/bin/env bash
# Full API-level regression on the running platform: demo scenario through the gateway (with resilience),
# then the role sign-up flow. Prints one summary block per suite.
cd "$(dirname "$0")"
sed -i 's/\r$//' *.sh
echo "########## demo scenario through the gateway (with resilience)"
MODE=gateway bash demo.sh 2>&1 | grep -E "^(PASS|FAIL)|passed|==" | tail -60
echo "########## role sign-up flow"
bash check-roles-live.sh 2>&1 | grep -E "^(PASS|FAIL)|passed"
