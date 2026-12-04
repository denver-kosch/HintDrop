# HintDrop

HintDrop is a mobile wishlist app for iOS and Android. Create a list, save gift ideas, and share the list so recipients can reserve gifts without spoiling the surprise.

## Run locally

Install dependencies with `pnpm install`. Use `.env.example` for the Expo API settings. In your local `.env`, also set `SERVER_PORT`, the PostgreSQL `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASS`, and an app `SECRET`. Then run `pnpm all` from the project root. Scan the Expo QR code to open the app on your phone. To run the two parts separately, use `pnpm front` and `pnpm back`.

## Test Express against Supabase

Keep the regular local `.env` and `pnpm all` unchanged. Copy `.env.supabase.test.example` to `.env.supabase.test.local`. In your dev Supabase project, use **Connect → Session pooler** (port 5432) and download the database CA certificate from the database settings. Put the connection URL, project ref, and certificate path in the local file. The connection URL contains your database password: keep it out of chat and Git.

Run `pnpm test:supabase`. It starts a temporary Express instance on localhost, tests with disposable accounts and a list, and removes its test records. It uses the existing HintDrop login and never points the normal app at Supabase. Apply the schema migration to the test project before running it.

## Try the Supabase email login

With the same local-only test configuration, run `pnpm dev:supabase --web` for a browser test on your Mac, or `pnpm dev:supabase --ios` for the iOS simulator. The dev API only listens on localhost. With Tailscale connected, the web command also makes a private HTTPS phone preview (see below). This does not change `pnpm all`.

In HintDrop Dev, open **Authentication → Users** and use **Add user → Create new user** with **Auto Confirm User** for a disposable test account. Sign in with that account in HintDrop and choose a username. Do not use an existing password. Self-service email signup, recovery, and production hosting are not part of this pass.

## Try Google sign-in

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client for the dev project. Set the JavaScript origin to `http://localhost:8082` and its authorized redirect URI to the callback shown in Supabase's Google provider settings (`https://<project-ref>.supabase.co/auth/v1/callback`). Keep the app in Testing for now. Only basic identity scopes (`openid`, email, profile) are needed.
2. In Supabase, open **Authentication → Sign In / Providers → Google**, enable Google, and enter the Google client ID and secret. Leave nonce checks enabled. Do not put the Google secret in an Expo env var or commit it.
3. Under **Authentication → URL Configuration → Redirect URLs** in Supabase, add `http://localhost:8082/` and `com.dkosch.hintdrop://auth/callback`. The app return URLs go here, not in Google.
4. Run `pnpm dev:supabase --web`, open `http://localhost:8082/`, then use **Sign in with Google** from Login. A new account chooses a HintDrop username; an existing linked account keeps its profile. Log out and test a second sign-in.

For real Google sign-in on mobile, use a rebuilt HintDrop native app, not Expo Go. For a native layout preview with the Supabase dev database, follow **Test in Expo Go** below. The native build registers the HintDrop return link and includes Expo Crypto. The local Supabase launcher still serves a loopback-only API, so test on a simulator or emulator that can reach the Mac's loopback. Before testing on a physical phone, configure an API address it can reach over HTTPS.

## Test in Expo Go

Put your Mac and phone on the same Wi-Fi with Tailscale connected on both. Run `pnpm dev:supabase --expo-go` and scan the new QR code with your phone. Expo serves the native bundle over Wi-Fi. The app talks to the Supabase dev backend over a private Tailscale HTTPS address, not `127.0.0.1`.

Sign in with your confirmed HintDrop Dev email test account. The Google logo is a placeholder in Expo Go; use the web preview for real Google login. The Expo Go preview runs on a different port so you can leave the Supabase web preview open. Ctrl+C stops the Expo Go preview and unshares its API.

## Open the dev web app on your phone

Connect Tailscale on your Mac and phone. Run `pnpm dev:supabase --web` and open the **Phone preview** HTTPS URL printed in the terminal on your phone. If Tailscale asks you to enable Serve or HTTPS, follow its setup prompt. Add that exact HTTPS URL (including port and trailing slash) to the dev project's Supabase **Redirect URLs** for Google sign-in. Do not change the Google OAuth callback.

The phone gets a snapshot at startup rather than direct access to Metro. Restart the command to pick up code changes on your phone. The Mac's localhost preview still reloads live. Ctrl+C closes both. Use `pnpm dev:supabase --web --local-only` when you don't want a phone preview.

## Where things live

- `app/`: Screens. `app/_layout.tsx` defines the navigators and routes.
- `components/`: Reusable controls and dialogs. Screen-specific pieces can stay in the screen.
- `styles.tsx`: Theme, colors, and styles. Screens call the matching `use…Styles` hook.
- `services/apiCall.ts`: The app's backend requests. `types.tsx` holds shared types.
- `backend/api/`: Express handlers. `backend/models.js` defines the Sequelize models, and `backend/migrations/` contains database repairs.

For a quick type check, run `pnpm exec tsc --noEmit`.
