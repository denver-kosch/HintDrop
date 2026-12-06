# HintDrop backend on TrueNAS

This app runs the Node backend only. Expo stays on the Mac while you test, and Supabase still holds the database and manages authentication. TrueNAS stores the uploaded files. This setup does not expose the app to the internet.

## 1. Create a home for the uploads

In TrueNAS, create a `hintdrop` parent dataset and a dedicated `photos` child dataset, for example `/mnt/vault/hintdrop/photos` if the pool is named `vault`. Give numeric UID/GID `1000:1000` write access and directory traversal on the photos dataset. Do not make it world-writable. Verify in TrueNAS that the photos path is a mounted dataset, not just an ordinary directory (for example, `zfs get mounted vault/hintdrop/photos` should report `yes`).

The app mounts that dataset at `/data/images`. The backend creates `gifts/` and `profilePic/` there, using the same filename layout as the Mac. It checks for an actual mount and verifies that both directories are writable before listening. Docker is configured not to create a missing host path on your behalf. The rest of the container filesystem is read-only.

For an existing **Dev** database, copy the contents of the Mac’s `.hintdrop-supabase-images/` into the dataset, retaining the subdirectories and filenames. Use the image folder from the same Supabase project as the database records. Pause uploads for the final copy, keep the Mac copy until verification, and do not copy real files into a clean beta project unless you are also migrating the matching records. Do not use `--delete` for the first copy.

Keep the photos in a dedicated snapshot/backup task, and keep an independent copy off the NAS. A snapshot on the same pool is not an off-NAS backup. Database backups and photos need to correspond when you restore them, since filenames depend on database IDs and versions.

## 2. Set up private configuration

Create a separate `/mnt/vault/hintdrop/config` directory or dataset. Copy `backend.env.example` there as `backend.env` and fill in the **Session pooler** connection settings and the Supabase project URL and publishable key. Place the database CA certificate from that project at `supabase-ca.crt` in the same config directory. The app reads the env file from the host and mounts the certificate read-only. Keep `backend.env` readable only by the NAS administrator and Docker, not in Git, a public share, Compose YAML, or the mobile build. The optional Auth delete key is server-only.

Apply the matching migrations in `supabase/migrations/` to the intended Supabase project before starting the app, skipping any already applied. The image requires TLS and `DB_SYNC=false`; starting the container does not modify the database schema.

## 3. Load and install the app

Check the NAS architecture (`uname -m`). For an x86-64 NAS, run this from the repo on the Mac:

```sh
docker buildx build --platform linux/amd64 --load -f Dockerfile.backend -t hintdrop-backend:beta-1 .
docker save -o /tmp/hintdrop-backend-beta-1.tar hintdrop-backend:beta-1
```

Transfer the image archive over your private network, then run `sudo docker load -i /path/to/hintdrop-backend-beta-1.tar` (use the name of the archive you transferred) from an authorized NAS shell. In TrueNAS **Apps → Discover → ⋮ → Install via YAML**, name it `hintdrop` and paste `compose.yaml` with the approved `/mnt/vault/hintdrop` paths. Keep the image tag consistent between the archive and YAML. This uses a locally loaded image, not a registry.

The baseline port mapping binds only to the NAS loopback. Verify `curl -fsS http://127.0.0.1:3317/healthz` on the NAS or through an SSH port forward. For access from your phone, add a private HTTPS reverse proxy or VPN path that can reach the backend; don’t open port 3317 on the router. With the HTTPS endpoint set, use `EXPO_PUBLIC_HINTDROP_API_ORIGIN` in the Expo client along with the matching Supabase URL and publishable key. The separate Expo web host for the staff dashboard and web invite landing page is not included in this backend-only app.

## 4. Before pointing a beta build at it

- Check that the app is healthy and only reachable where intended.
- Upload one profile photo and one gift photo from a disposable account. Verify files appear under the mounted dataset and the app can read them.
- Recreate the container without recreating the dataset. Confirm both photos still load.
- Confirm photo uploads fail at startup if the mount is omitted or read-only, and practice restoring a copy to a **test** dataset.
- Keep the previous image and the Mac configuration as rollback options.


## Private phone test with the TrueNAS Tailscale app

The backend stays on NAS loopback. For a Tailscale app with host networking, copy
`enable-hintdrop-https.sh` to the NAS and run it as an administrator. It adds only
a private Serve route on HTTPS port 8443, checks that the port is not already used
or exposed via Funnel, and does not change router settings. If Tailscale asks you
to enable HTTPS for your tailnet, follow the official activation prompt. Validate
the printed `/healthz` URL on a device connected to your tailnet.

Set `HINTDROP_NAS_API_ORIGIN` to that HTTPS origin in the ignored `.env.nas.local`.
On the Mac, run `pnpm dev:nas` and scan the QR code with your iPhone camera.
When Tailscale is running on the Mac, the QR uses the Mac's Tailscale IP; the
phone must be on the same tailnet and does not need the same Wi-Fi. If Tailscale
is off on the Mac, the QR falls back to Wi-Fi. To force the Wi-Fi QR, run
`pnpm dev:nas --lan`. Your phone still needs Tailscale for the private NAS API.
This command does not start another HintDrop backend. For the web dashboard, use
`pnpm dev:nas --web`; allow the exact localhost web origin in Supabase if you
test Google OAuth there.

Use a disposable HintDrop account to upload one profile photo and one gift photo,
confirm the files are under `/mnt/vault/hintdrop/photos`, and reload them after
recreating the app container.
