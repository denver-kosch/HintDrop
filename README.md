# Kindwink

Kindwink is a shared wishlist app that helps friends and family avoid buying the same gift twice without spoiling the surprise.

**[Open the web beta](https://kindwink.denverandkylan.com/)** · [Release notes](CHANGELOG.md) · [Deployment guide](deploy/truenas/README.md)

## How gift reservations work

Imagine you put a coffee grinder on your birthday list and share the list with two friends. One reserves the grinder, so the other knows to pick something else. You can still edit your list without seeing what they’ve planned.

- **Invitations** work once and expire after seven days. Owners can revoke unused links or remove people who already joined.
- **Purchase tracking** stays private to the shopper. Releasing a reservation or losing access to the list clears the purchase status.
- **Text exports** let people read a wishlist without an account. The copy leaves out reservations, purchase status, and invite links.

## Inside the application

| Layer | Implementation |
| --- | --- |
| Client | TypeScript, React Native, and Expo share [screens](app/) and [components](components/) across web and mobile. |
| API | The [client service](services/apiCall.ts) sends requests to [Node.js and Express handlers](backend/api/) for lists, gifts, and reservations. |
| Database | [Sequelize models](backend/models.js) describe the PostgreSQL data model. [SQL migrations](supabase/migrations/) track schema changes. |
| Authentication | Supabase Auth supports email and Google sign-in. After signing in, an invited shopper returns to the same invitation. |
| Deployment | The [Docker image](Dockerfile.backend) packages the API. The TrueNAS deployment keeps uploaded photos on persistent storage outside the container. |

### Account deletion and cleanup

Deleting an account affects other people’s lists too. Kindwink removes the user’s own lists and releases their reservations on other lists. It stops serving deleted photos immediately and retries file cleanup separately. Staff can preview the impact of a deletion before approving it.

## Development

The project started as **HintDrop**. The repository, environment variables, and native app identifiers still use that name. See the [Kindwink web migration notes](docs/kindwink-web-cutover.md) for details.

<details>
<summary>Local setup, Supabase configuration, testing, and deployment</summary>

## Run locally

Install dependencies with `pnpm install`. Use `.env.example` for the Expo API settings. In your local `.env`, also set `SERVER_PORT`, the PostgreSQL `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASS`, and an app `SECRET`. Then run `pnpm all` from the project root. Scan the Expo QR code to open the app on your phone. To run the two parts separately, use `pnpm front` and `pnpm back`.

## Test Express against Supabase

Keep the regular local `.env` and `pnpm all` unchanged. Copy `.env.supabase.test.example` to `.env.supabase.test.local`. In your dev Supabase project, use **Connect → Session pooler** (port 5432) and download the database CA certificate from the database settings. Put the connection URL, project ref, and certificate path in the local file. The connection URL contains your database password: keep it out of chat and Git.

Run `pnpm test:supabase`. It starts a temporary Express instance on localhost, tests with disposable accounts and a list, and removes its test records. It uses the existing HintDrop login and never points the normal app at Supabase. Apply the schema migration to the test project before running it.

## Try the Supabase email login

With the same local-only test configuration, run `pnpm dev:supabase --web` for a browser test on your Mac, or `pnpm dev:supabase --ios` for the iOS simulator. Expo and the dev API use the Mac’s LAN IP by default. Use this only on a trusted network. With Tailscale connected, the web command also makes a private HTTPS phone preview (see below). This does not change `pnpm all`.

For an admin-created test account, go to **Authentication → Users → Add user → Create new user** in HintDrop Dev and select **Auto Confirm User**. For self-service signup, set up email delivery first.

## Enable self-service email signup

1. In HintDrop Dev, leave **Allow new users to sign up** and **Confirm email** enabled under **Authentication → Sign In / Providers**. Do not turn confirmation off to work around email delivery.
2. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a verified sender in **Authentication → Emails → SMTP Settings**. Supabase's default service is limited to project team addresses and does not support editing templates on new Free projects. Keep SMTP credentials in Supabase, not this repo. Turn off link tracking for Auth emails if your provider enables it by default.
3. In **Authentication → Emails → Templates → Confirm signup**, set the subject to `Confirm your HintDrop account` and paste [the signup template](supabase/templates/confirm-signup.html). It sends a code using `{{ .Token }}`, not a link. No additional redirect URLs are needed for email signup.
4. Run `pnpm dev:supabase --web`. Open a fresh list invite in a signed-out browser, select **Sign in → Create an account**, enter an email and a new password, and then enter the code from the inbox. Choose a username and confirm that you land back on **Join a list** with **Accept invite** available. After logging out, sign back in with the new email and password. The same code flow works without leaving HintDrop in the Supabase Expo preview.

## Enable password reset

1. In HintDrop Dev, open **Authentication → Emails → Templates → Reset password**. Set the subject to `Reset your HintDrop password` and paste [the reset password template](supabase/templates/reset-password.html). Use the same SMTP settings as signup. This is a separate template from **Confirm signup** and needs no new redirect URL.
2. Run `pnpm dev:supabase --web` and open **Forgot password?** from Login. Use an existing disposable email account you control. Enter the emailed code, choose a new password, then log in. Confirm the old password no longer works and the new one opens the same profile.
3. To test from an invitation, start in a signed-out private browser window from a fresh invite link. Reset, log in with the new password, and check that **Accept invite** is still available.

The reset uses a temporary session for changing the password and verifies the new credentials in a separate session. It never signs the user into HintDrop automatically. For a Google-linked account, sign in with Google and open **Profile → Email password**. Enter the code mailed to the account’s verified sign-in email to add or update its password. This does not create another account or remove Google sign-in.

## Try Google sign-in

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client for the dev project. Set the JavaScript origin to `http://localhost:8082` and its authorized redirect URI to the callback shown in Supabase's Google provider settings (`https://<project-ref>.supabase.co/auth/v1/callback`). Keep the app in Testing for now. Only basic identity scopes (`openid`, email, profile) are needed.
2. In Supabase, open **Authentication → Sign In / Providers → Google**, enable Google, and enter the Google client ID and secret. Leave nonce checks enabled. Do not put the Google secret in an Expo env var or commit it.
3. Under **Authentication → URL Configuration → Redirect URLs** in Supabase, add `http://localhost:8082/` and `com.dkosch.hintdrop://auth/callback`. The app return URLs go here, not in Google.
4. Run `pnpm dev:supabase --web`, open `http://localhost:8082/`, then use **Sign in with Google** from Login. A new account chooses a HintDrop username; an existing linked account keeps its profile. Log out and test a second sign-in.

For real Google sign-in on mobile, use a rebuilt HintDrop native app, not Expo Go. For a native layout preview with the Supabase dev database, follow **Test in Expo Go** below. The native build registers the HintDrop return link and includes Expo Crypto. The local Supabase launcher still serves a loopback-only API, so test on a simulator or emulator that can reach the Mac's loopback. Before testing on a physical phone, configure an API address it can reach over HTTPS.

## Test in Expo Go

Run `pnpm dev:supabase --expo-go`. The launcher chooses a mode at startup:

- **Tailscale connected on the Mac:** Connect Tailscale on your phone, scan **Expo Go over Tailscale**, and sign in with your HintDrop Dev email test account. Both the native bundle and the HTTPS API are private to Tailscale.
- **Tailscale off or unavailable:** The launcher runs the usual local Expo setup (`pnpm all`). Use the same Wi-Fi on both devices, scan the normal Expo QR code, and sign in with your local HintDrop account. This uses the local database, not Supabase. Add `--local-only` to choose this mode even when Tailscale is connected.

The Google logo is a placeholder in Expo Go. Use the web preview for real Google sign-in. Ctrl+C stops the preview.

## Open the dev web app on your phone

Connect Tailscale on your Mac and phone. Run `pnpm dev:supabase --web` and open the **Phone preview** HTTPS URL printed in the terminal on your phone. If Tailscale asks you to enable Serve or HTTPS, follow its setup prompt. Add that exact HTTPS URL (including port and trailing slash) to the dev project's Supabase **Redirect URLs** for Google sign-in. Do not change the Google OAuth callback.

The phone gets a snapshot at startup rather than direct access to Metro. Restart the command to pick up code changes on your phone. The Mac’s LAN preview still reloads live. On the Mac, use `http://localhost:8082/` for Google sign-in; on a phone, use the private HTTPS preview for Google sign-in. Ctrl+C closes both. Use `pnpm dev:supabase --web --local-only` when you don't want a phone preview.

## Test invitations and purchases

On the owner account, open a shareable list and select **Share list → Create invite link**. Each link is viewer-only, works once, and expires after seven days. Use **Revoke** for unused links and **People with access** to remove someone who already joined. Only send a link to the person you intend to invite.

To test from a text message, run `pnpm dev:supabase --web` with Tailscale on both devices. Create and copy an invite from the **Phone preview** URL, then send it from Messages. Open it as a different user in the phone's browser. The link opens **Join a list** at `/invite/`. Sign in if needed, then tap **Accept invite**. The invite stays in the same browser tab through Google sign-in. Paste the link into a private browser tab to test as a signed-out user if you are already signed in as the owner.

Leave the web preview running while testing. For Expo Go, use **Lists → Join with an invite** and paste the link instead. Older browser links to the home page still work. For another HTTPS host, set `EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN` and serve the web app at both `/` and `/invite/`. Opening a text directly in the installed app would need a public domain and a signed build; this test stays in the browser.

On the shopper account, reserve a gift, then use **Mark as purchased** in **Your Reservations** or Gift Details. The owner and other shoppers do not see your purchase status. Releasing a reservation or losing access clears it.

## Try the admin dashboard

1. Apply `20261205152500_add_admin_dashboard.sql`, `20261205153700_add_account_deletion.sql`, `20261205154300_add_account_suspensions.sql`, and `20261205160000_add_admin_deletion_reviews.sql` from `supabase/migrations/` to HintDrop Dev, in that order.
2. Sign into HintDrop Dev as yourself and finish setting up your username. In **Supabase → Authentication → Users**, copy the **User UID** for that same account. Put it in the ignored `.env.supabase.test.local` as `HINTDROP_SUPERADMIN_AUTH_ID=<your Supabase User UID>`. This is the only superadmin. Do not prefix the setting with `EXPO_PUBLIC_`.
3. Run `pnpm dev:supabase --web`, sign in normally, and open `http://localhost:8082/admin/` in the same browser. Signed-out visitors and non-staff are sent back to the home page. Browse recent linked accounts, filter by role, or search by username. The superadmin can also search by email, grant or remove admin, preview deletion, and open **Activity** to review recent role changes and deletions.
4. To enable permanent deletion, create a **secret key** (`sb_secret_…`) for **HintDrop Dev** and set it as `SUPABASE_ACCOUNT_DELETE_KEY` in `.env.supabase.test.local`. Keep it server-only, never under `EXPO_PUBLIC_`, and restart. Without the key, the dashboard only previews the impact.
5. Test with disposable accounts first. As superadmin, open **Preview deletion** and type the full username exactly. Staff must be demoted before deleting them; the superadmin cannot be deleted here. The delete removes the Auth account, profile and owned lists, releases reservations on other lists, and leaves only a dismissible notice under **Lists** for affected members. Photos stop being served and are removed from disk by a retryable cleanup job. The audit stores numeric account IDs and the action, not copies of account or list content.

6. In the account details, Admins can suspend ordinary users without removing data. Only the superadmin can suspend admins or use **Restore access**. Existing sessions are blocked at their next app request. Suspending an admin removes their admin role; restoring access does not restore it. The superadmin cannot be suspended here. Suspension does not require a Supabase secret key. The **Suspended** filter and **Activity** log show these changes.

7. Regular admins can **Request deletion** for an ordinary account and must provide a reason. Only one request can be waiting for review per target account, but an admin can request deletion for several different accounts. The superadmin opens **Requests** to review the reason and deletion impact. **Dismiss request** leaves the account unchanged. **Approve and delete account** still requires the exact username and the configured deletion key. Reasons are removed from the queue when resolved; actions remain in **Activity**.

## Test a shared 18+ list

Apply `20261205163000_add_adult_list_flags.sql` in HintDrop Dev before restarting. The local backend applies the same columns when it starts with database sync enabled.

- Turn on **Mark list 18+** while creating or editing a list. Owners can still work on their list normally. In a second account, a shared or invited recipient sees **18+ list**, not the title or gifts, until selecting **I'm 18 or older**. Gift details, photos, and reservations use the same check.
- In the admin dashboard, open **List safety** and search by the owner's exact username or the list ID, then select **Review contents**. Admins can review lists open to sharing or with an active recipient; only the superadmin can review completely private lists. Gift photos only load when opened, and reservation and purchase details are hidden. A staff flag stays in effect if the owner turns their own off. Changing either flag invalidates previous confirmations.

### Send a wishlist outside HintDrop

On a list you own, open **Share → Export wishlist**. Preview a plain-text copy, then share through the phone or copy it to paste into a message. A recipient can read it on Android, iPhone, or the web without a HintDrop account. The copy includes gift names, prices, quantities, and product links where available. Notes are optional. It never includes reservations, purchase status, or an invite. Copies are not live or revocable; owner or staff 18+ flags require an explicit adults-only acknowledgment and add a warning to the copy. Closed lists cannot be exported.

### List reports, appeals, and sharing safety (Supabase)

Apply `20261205173000_add_list_reports.sql` if it is not already installed, then apply these files from `supabase/migrations/` in order:

1. `20261205180000_add_user_blocks.sql`
2. `20261205181000_add_report_decisions.sql`
3. `20261205182000_add_list_appeals.sql`

Restart the Supabase backend. Shared-list recipients can report the list or use **Sharing options → Leave list**. They can also block its owner after opening the list, or manage blocks by username under **Profile → Blocked users**. Leaving releases reservations on that list. Blocking ends existing mutual shares, releases reservations on those lists, and prevents future shares or invite joins in either direction. Unblocking does not restore removed access.

In **/admin/ → List safety**, staff can open pending reports, inspect current list contents, and dismiss the report or close the list. Regular admins cannot review their own reports; the superadmin can. The reporter receives a private decision update on Home. Closing hides the list from recipients and revokes unused invite links but preserves its contents and existing memberships. The owner can inspect the closed list, remove individual gifts, and submit an appeal. Staff can reopen it or keep it closed; owners cannot review their own appeals. Reopening restores visibility to recipients whose access is still active. The owner receives the appeal decision on Home.

### Self-service account deletion (Supabase)

1. Apply `supabase/migrations/20261205170000_allow_self_account_deletion.sql` after the previous migrations.
2. In Supabase **Authentication → Email Templates → Magic link or OTP**, set the subject to **Your HintDrop verification code** and paste `supabase/templates/email-verification.html`. Use the code template, not a clickable sign-in link. No changes are needed to the signup or password-reset templates.
3. With the server-only account deletion key and superadmin already configured, set `HINTDROP_SELF_DELETION=true` in the ignored `.env.supabase.test.local`. Restart `pnpm dev:supabase --web`.
4. Sign in with a disposable, non-admin account. Open **Profile → Delete account**. It requires the account's exact username and a one-time code sent to its verified sign-in email. A Google-created account does not need a password. Deletion removes the account, owned lists and gifts, and releases its reservations on other lists. Shared recipients receive a generic removal notice. Staff accounts cannot use this flow while they retain staff access.

The local-login fallback and the current Expo Go dev launcher do not enable self-service deletion. A deployed Supabase-backed app can enable it with the same backend settings.

- This is a manual flag with recipient self-confirmation. HintDrop does not collect or verify a birth date for this check.

## Where things live

- `app/`: Screens. `app/_layout.tsx` defines the navigators and routes.
- `components/`: Reusable controls and dialogs. Screen-specific pieces can stay in the screen.
- `styles.tsx`: Theme, colors, and styles. Screens call the matching `use…Styles` hook.
- `services/apiCall.ts`: The app's backend requests. `types.tsx` holds shared types.
- `backend/api/`: Express handlers. `backend/models.js` defines the Sequelize models, and `backend/migrations/` contains database repairs.

For a quick type check, run `pnpm exec tsc --noEmit`.

## Deploy the backend on TrueNAS

See the [TrueNAS deployment guide](deploy/truenas/README.md) for the image, Supabase configuration, and persistent photo dataset.

## iPhone beta

See the [HintDrop TestFlight checklist](docs/testflight.md) for the first signed build and external beta.

</details>
