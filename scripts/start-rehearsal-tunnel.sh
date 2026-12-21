#!/usr/bin/env bash
# Run inside the dedicated rehearsal directory on VM103.
set -euo pipefail
umask 077
expected="${1:?Expected Cloudflare tunnel UUID required}"
[[ "$expected" =~ ^[a-f0-9-]{36}$ ]]
[[ -t 0 && -f compose.env && -f compose.rehearsal.yaml && -f compose.rehearsal-tunnel.yaml ]]
[[ ! -e tunnel.token && ! -L tunnel.token ]]
printf 'Dán token của tunnel FCFund rồi Enter (không hiện ký tự): ' >&2
IFS= read -rs token
printf '\n' >&2
printf '%s' "$token" | python3 -c '
import base64, json, sys
try:
    token = sys.stdin.read()
    decoded = json.loads(base64.urlsafe_b64decode(token + "=" * (-len(token) % 4)))
    assert decoded["t"] == sys.argv[1] and decoded["a"] and decoded["s"]
except (ValueError, KeyError, AssertionError):
    sys.exit("Token không đúng tunnel; chưa lưu hoặc khởi động connector.")
' "$expected"
(set -C; printf '%s\n' "$token" > tunnel.token)
unset token
export FCFUND_TUNNEL_UID FCFUND_TUNNEL_GID
FCFUND_TUNNEL_UID=$(id -u)
FCFUND_TUNNEL_GID=$(id -g)
dc() { docker compose -p fcfund-rehearsal --env-file compose.env -f compose.rehearsal.yaml -f compose.rehearsal-tunnel.yaml "$@"; }
dc config --quiet
dc up -d --no-deps --no-build --pull never app
dc up -d --no-deps --no-build --pull never tunnel
dc ps
