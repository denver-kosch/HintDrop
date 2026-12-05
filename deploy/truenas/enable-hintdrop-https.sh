#!/usr/bin/env bash
set -euo pipefail

port=8443
target=http://127.0.0.1:3317
if [ "$(id -u)" -ne 0 ]; then
    echo "Run this from an administrative TrueNAS shell or with sudo."
    exit 1
fi
curl -fsS --max-time 5 "$target/healthz" >/dev/null
nas_ip="$(ip -4 -o addr show tailscale0 | awk '{print $4}' | cut -d/ -f1 | head -1)"
if [ -z "$nas_ip" ]; then
    echo "The NAS Tailscale interface is not running. No route was changed."
    exit 1
fi

# TrueNAS typically runs Tailscale as an app, with host networking.
if command -v tailscale >/dev/null; then
    ts=(tailscale)
else
    matches=()
    while IFS= read -r id; do
        [ -n "$id" ] || continue
        if [ "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$id")" = host ] \
            && docker exec "$id" tailscale ip -4 2>/dev/null | grep -Fxq "$nas_ip"; then
            matches+=("$id")
        fi
    done < <(docker ps --format '{{.ID}} {{.Names}} {{.Image}}' | awk 'tolower($0) ~ /tailscale/ {print $1}')
    if [ "${#matches[@]}" -ne 1 ]; then
        echo "Could not identify exactly one host-network Tailscale app. No route was changed."
        exit 1
    fi
    ts=(docker exec "${matches[0]}" tailscale)
fi
if ! "${ts[@]}" ip -4 | grep -Fxq "$nas_ip"; then
    echo "The Tailscale client does not match the NAS interface. No route was changed."
    exit 1
fi
dns="$("${ts[@]}" status --json | python3 -c '
import json, re, sys
status = json.load(sys.stdin)
name = status.get("Self", {}).get("DNSName", "").rstrip(".")
if status.get("BackendState") != "Running" or not re.fullmatch(r"[a-z0-9.-]+\.ts\.net", name):
    sys.exit("The NAS does not have an active Tailscale HTTPS hostname.")
print(name)
')"

check_route() {
    "${ts[@]}" serve status --json | python3 -c '
import json, sys
config = json.load(sys.stdin) or {}
dns, port, target = sys.argv[1:]
key = f"{dns}:{port}"
# Never install onto a port already marked for public Funnel access or
# replace another service using this port, including foreground Serve.
def configs(item):
    yield item
    for foreground in (item.get("Foreground") or {}).values():
        yield from configs(foreground)

matching = False
for settings in configs(config):
    if any(k.endswith(f":{port}") and value for k, value in (settings.get("AllowFunnel") or {}).items()):
        sys.exit("This port has Funnel enabled. No route was changed.")
    web = (settings.get("Web") or {})
    occupied = port in (settings.get("TCP") or {}) or any(k.endswith(f":{port}") for k in web)
    if occupied:
        handlers = web.get(key, {}).get("Handlers", {})
        if settings is not config or set(handlers) != {"/"} or handlers["/"].get("Proxy", "").rstrip("/") != target:
            sys.exit("Another service is already using this Tailscale port. No route was changed.")
        matching = True
print("ready" if matching else "free")
' "$dns" "$port" "$target"
}

if [ "$(check_route)" = free ]; then
    "${ts[@]}" serve --bg --https="$port" "$target"
fi
test "$(check_route)" = ready
printf 'Private HintDrop health check: https://%s:%s/healthz\n' "$dns" "$port"
