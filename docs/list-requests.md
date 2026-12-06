# List requests

Username shares now land under **Lists → List requests**. The recipient can accept,
decline, block, or report the sender. Recipients can turn off new username requests
without turning off invite links. There is one open request per sender/recipient
pair; requests expire after seven days and a decline starts a 48-hour cooldown.
There are no push notifications. Reports about senders appear in the private admin
dashboard under **List safety → Pending user reports**, separate from list reports.

Before deploying to TrueNAS, apply
`supabase/migrations/20261205214000_add_list_share_requests.sql` to the matching
Supabase database, then deploy the matching backend and update the filtered proxy
from `deploy/truenas/cloudflare/nginx.conf` before releasing the new client.
Do not point Cloudflare directly at the backend. Existing memberships and invite
links are retained. The new backend rejects the old automatic-share endpoint;
the new client uses a separate URL so that a request cannot accidentally grant
access against an older backend.

The regular local database startup applies the migration automatically when
local database syncing is enabled. For the Supabase development runner, apply the
migration to that project's database first. Smoke-test with two accounts: send a
request and confirm the list stays hidden until accepted; then try decline, report,
and block on other requests. A block must also prevent accepting a link from that
sender. Staff review uses the private dashboard; ordinary admins can't review
reports they submitted themselves.
