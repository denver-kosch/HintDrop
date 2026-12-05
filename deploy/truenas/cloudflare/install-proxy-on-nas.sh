#!/usr/bin/env bash
set -euo pipefail

stage="$(cd -- "$(dirname -- "$0")" && pwd)"
config=/mnt/vault/hintdrop/config
if [ "$(id -u)" -ne 0 ]; then
    echo 'Run this as a TrueNAS administrator with sudo.'
    exit 1
fi
test -d "$config" && test ! -L "$config"
curl -fsS --max-time 5 http://127.0.0.1:3317/healthz >/dev/null

# Identify the existing connector without ever reading its token or environment.
if [ "$#" -eq 1 ]; then
    docker inspect --format '{{.State.Running}}' "$1" | grep -Fxq true
    connector="$1"
else
    mapfile -t ids < <(docker ps --format '{{.ID}} {{.Image}}' | awk '$2 ~ /(^|\/)cloudflared([:@]|$)/ {print $1}')
    if [ "${#ids[@]}" -ne 1 ]; then
        echo 'Could not identify exactly one running cloudflared container. No changes made.'
        echo 'Rerun with the existing TrueNAS connector container name as the only argument.'
        exit 1
    fi
    connector="${ids[0]}"
fi
mode="$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$connector")"
origin=127.0.0.1
cidr=''
if [ "$mode" != host ]; then
    read -r origin cidr < <(
        docker inspect --format '{{json .NetworkSettings.Networks}}' "$connector" | python3 -c '
import ipaddress, json, sys
networks = []
for network in json.load(sys.stdin).values():
    if network.get("Gateway") and network.get("IPAddress"):
        addr = ipaddress.IPv4Interface("{}/{}".format(network["IPAddress"], network["IPPrefixLen"]))
        gateway = ipaddress.IPv4Address(network["Gateway"])
        if gateway in addr.network:
            networks.append((gateway, addr.network))
if len(networks) != 1:
    sys.exit("The connector needs a single IPv4 Docker network for automatic setup.")
print(*networks[0])
'
    )
    ip -4 -o address show | awk -v host="$origin" '{split($4, addr, "/"); if(addr[1]==host) found=1} END {exit !found}'
fi

proxy_file="$config/public-api.conf"
temp="$(mktemp "$config/public-api.XXXXXX")"
trap 'rm -f -- "$temp"' EXIT
python3 - "$stage/nginx.conf" "$temp" "$origin" "$cidr" <<'PY'
import ipaddress
import pathlib
import sys

source, target, origin, cidr = sys.argv[1:]
text = pathlib.Path(source).read_text()
if cidr:
    gateway = str(ipaddress.IPv4Address(origin))
    network = str(ipaddress.IPv4Network(cidr))
    text = text.replace('        listen 127.0.0.1:3320;',
                        f'        listen 127.0.0.1:3320;\n        listen {gateway}:3320;')
    text = text.replace('        location / {',
                        f'        allow 127.0.0.1;\n        allow {network};\n        deny all;\n\n        location / {{')
pathlib.Path(target).write_text(text)
PY

instances="$(midclt call app.query '[["id","=","hintdrop-edge"]]')"
if python3 -c 'import json, sys; sys.exit(not bool(json.loads(sys.argv[1])))' "$instances"; then
    test -f "$proxy_file" && cmp -s "$temp" "$proxy_file" || {
        echo 'An existing edge app has a different configuration. No changes made.'
        exit 1
    }
else
    if [ -n "$(ss -H -ltn 'sport = :3320')" ]; then
        echo 'Port 3320 is already in use. No existing service was changed.'
        exit 1
    fi
    if [ -e "$proxy_file" ]; then
        cmp -s "$temp" "$proxy_file" || { echo 'Existing proxy config differs; not overwriting it.'; exit 1; }
    else
        install -o root -g root -m 0444 "$temp" "$proxy_file"
    fi
    docker compose -f "$stage/compose-proxy.yaml" config --quiet
    payload="$(python3 -c '
import json, pathlib, sys
print(json.dumps({"app_name": "hintdrop-edge", "custom_app": True,
                  "custom_compose_config_string": pathlib.Path(sys.argv[1]).read_text()}))
' "$stage/compose-proxy.yaml")"
    midclt call --job app.create "$payload"
fi

for _ in $(seq 1 25); do
    if curl -fsS --max-time 3 http://127.0.0.1:3320/healthz >/dev/null; then break; fi
    sleep 2
done
curl -fsS --max-time 3 http://127.0.0.1:3320/healthz
printf '\n'
docker run --rm --network "container:$connector" hintdrop-backend:beta-1 node -e '
const origin = process.argv[1];
(async () => {
    for (const [path, expected] of [[ "/healthz", 200 ], [ "/lists", 401 ], [ "/admin/", 404 ], [ "/admin/api/me", 404 ]]) {
        const res = await fetch(origin + path, { signal: AbortSignal.timeout(4000) });
        if (res.status !== expected) throw new Error(path + " returned " + res.status + " instead of " + expected);
        if (path === "/healthz" && (await res.json()).status !== "ok") throw new Error("Backend health response did not match");
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
' "http://$origin:3320"
printf 'Existing Cloudflare connector can reach the filtered API.\nCloudflare Service URL: http://%s:3320\n' "$origin"
