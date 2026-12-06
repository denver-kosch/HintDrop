# HintDrop web beta: feedback and quick actions

## Feedback before inviting testers

- In the app, go to **Profile → Help → Send feedback**. Send a bug, a suggestion,
  or something confusing. Feedback goes to **Admin → Feedback**, not the list or
  account abuse queues. No email is sent.
- Apply `supabase/migrations/20261206010000_add_beta_feedback.sql` to the same
  Supabase project used by the NAS. Local legacy database startup applies it
  automatically when database syncing is enabled.
- Build a fresh Linux AMD64 backend image with a new tag. Load it onto TrueNAS,
  change only the existing `hintdrop` app's image tag, and keep its current
  environment, certificate, and photo mount. Do not reinstall the app or change
  the `truenas` tunnel.
- In the live `hintdrop-edge` configuration on the NAS, add this line inside the
  `map` block. Keep the existing bind addresses and subnet restrictions.

  ```nginx
  ~^(POST|OPTIONS):/feedback$ 1;
  ```

- Back up the file first. To validate the updated file **on the NAS**, let the
  temporary Nginx process see the NAS network, just like the running edge app:

  ```sh
  conf=/mnt/vault/hintdrop/config/public-api.conf
  sudo docker run --rm --network host --entrypoint nginx \
    -v "$conf:/etc/nginx/hintdrop.conf:ro" \
    nginx:stable-alpine -t -c /etc/nginx/hintdrop.conf
  ```

  If the test passes, stop and start only `hintdrop-edge` in TrueNAS Apps.
  Verify public `/healthz` returns 200, a signed-out POST to `/feedback` returns
  401, and public `/admin/api/feedback` returns 404. Use the private Tailscale
  backend for admin review; don't add a public route for it.

## Test before sharing the beta link

1. Send one short test report from a signed-in test account over the public URL.
   Confirm it appears exactly once in the private Feedback queue and can be
   marked reviewed.
2. Use a disposable list to try the row's `⋯` button. Cancel a nonempty-list
   deletion and confirm the list and its gifts are still there. Check that a
   shared list offers **Leave shared list**, not **Delete list**, and a reserved
   gift offers **Release reservation**, not **Delete gift**.
3. On the hosted frontend, try both an iPhone touch screen and a desktop browser.
   The tester site and the private admin dashboard should never share a public
   admin API route.
