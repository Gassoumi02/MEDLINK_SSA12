#!/usr/bin/env bash
# Shows what docker is doing right now (running builds, compose processes, disk, memory).
echo "== compose/build processes"; ps -eo pid,etime,cmd | grep -E "docker (compose|buildx)|buildkit" | grep -v grep | cut -c1-160
echo "== images"; docker images --format '{{.Repository}} {{.CreatedSince}}' | grep medilink | sort
echo "== disk"; df -h / | tail -1
echo "== memory"; free -m | head -2
