#!/usr/bin/env bash
set -euo pipefail

stage="$(cd -- "$(dirname -- "$0")" && pwd)"
dataset='vault/hintdrop'
base='/mnt/vault/hintdrop'
image='hintdrop-backend:beta-1'
name='hintdrop'

if [ "$(id -u)" -ne 0 ]; then
    echo "Run from the administrator's TrueNAS Shell or with sudo."
    exit 1
fi
if [ "$(uname -m)" != x86_64 ]; then
    echo "This staged image is for an x86-64 NAS."
    exit 1
fi

for item in backend.env supabase-ca.crt compose.yaml hintdrop-backend-beta-1-amd64.tar; do
    test -f "$stage/$item" && test ! -L "$stage/$item" || { echo "Missing or unsafe staged file: $item"; exit 1; }
done

if [ -n "$(ss -H -ltn 'sport = :3317')" ]; then
    echo "Port 3317 is already in use on this NAS. No existing service was changed."
    exit 1
fi

midclt call docker.config | python3 -c '
import json, sys
if not json.load(sys.stdin).get("pool"):
    sys.exit("Select an Apps pool in TrueNAS first. No settings were changed.")
'
midclt call app.query '[["id","=","hintdrop"]]' | python3 -c '
import json, sys
if json.load(sys.stdin):
    sys.exit("A HintDrop app already exists. No existing app was changed.")
'

# Only create new datasets. Do not change permissions on a pre-existing dataset.
if ! zfs list -H "$dataset" >/dev/null 2>&1; then
    zfs create "$dataset"
fi
if ! zfs list -H "$dataset/photos" >/dev/null 2>&1; then
    zfs create "$dataset/photos"
    chown 1000:1000 "$base/photos"
    chmod 0750 "$base/photos"
fi
test "$(zfs get -H -o value mountpoint "$dataset/photos")" = "$base/photos"
test "$(zfs get -H -o value mounted "$dataset/photos")" = yes

install -d -m 0700 "$base/config"
for item in backend.env supabase-ca.crt; do
    if [ -e "$base/config/$item" ]; then
        cmp -s "$stage/$item" "$base/config/$item" || { echo "Existing $item differs. Not overwriting it."; exit 1; }
    else
        mode=0600
        [ "$item" = backend.env ] || mode=0644
        install -m "$mode" "$stage/$item" "$base/config/$item"
    fi
done

docker image inspect "$image" >/dev/null 2>&1 || docker load -i "$stage/hintdrop-backend-beta-1-amd64.tar"
docker compose -f "$stage/compose.yaml" config --quiet
docker run --rm --read-only --network none --user 1000:1000 \
    --mount "type=bind,source=$base/photos,target=/data/images" "$image" node --input-type=module -e '
import {verifyMountedImageStorage} from "./imageStorage.js";
await verifyMountedImageStorage(process.env.HINTDROP_IMAGE_ROOT);
'
payload="$(python3 -c '
import json, pathlib, sys
print(json.dumps({"app_name": "hintdrop", "custom_app": True,
                  "custom_compose_config_string": pathlib.Path(sys.argv[1]).read_text()}))
' "$stage/compose.yaml")"
midclt call --job app.create "$payload"

for _ in $(seq 1 30); do
    if curl --fail --silent --max-time 2 http://127.0.0.1:3317/healthz; then
        printf '\nHintDrop is healthy on the NAS loopback. Photo dataset: %s/photos\n' "$base"
        exit 0
    fi
    sleep 2
done
echo 'The app was registered but did not become healthy; check the HintDrop app logs.'
exit 1
