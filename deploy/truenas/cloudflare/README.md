# HintDrop through the existing TrueNAS Cloudflare tunnel

Keep using the existing `truenas` connector. The NAS only needs a small
public-API filter, not a new Cloudflare tunnel or another connector token. The
HintDrop backend remains on port 3317; the public hostname must not reach it
directly.

1. In an authorized TrueNAS SSH shell, run:
   ```sh
   sudo bash /mnt/vault/dkosch/hintdrop-deploy/cloudflare/install-proxy-on-nas.sh
   ```
   The script identifies the existing running cloudflared container, creates
   only the `hintdrop-edge` API-filter app, and tests it from the connector's
   network. If multiple cloudflared containers are running, give the existing
   TrueNAS connector's container name as the sole argument. No credentials need
   to be entered.
2. In Cloudflare, keep `hintdrop-api.denverandkylan.com` on the existing
   `truenas` tunnel, and set its **Service URL** to the exact URL that the
   script prints. If the connector uses host networking, the default route
   `http://127.0.0.1:3320` is correct. If it uses a Docker network, the script
   prints that network's reachable gateway and limits it to the connector's
   subnet. Do not change any other routes or point this hostname at port 3317.
3. Open `https://hintdrop-api.denverandkylan.com/healthz` from outside
   Tailscale; it should return `{"status":"ok"}`. Unauthenticated
   `/lists` should return 401, while `/admin/` and `/admin/api/me` should
   return 404. The separate public invitation site is not part of this route.

To remove public access, stop only the `hintdrop-edge` app or remove only
the HintDrop API route. The private Tailscale URL and other published apps
are independent.
