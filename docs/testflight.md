# HintDrop’s first TestFlight build

The EAS project is `@dkosch1/HintDrop`. Keep the existing iOS bundle ID
`com.dkosch.hintdrop`; register the same ID under the Apple Developer team and
use it when you create HintDrop in App Store Connect. The `testflight` profile
builds a signed iOS store binary, increments its build number remotely, and
keeps Google sign-in off in that build. Development builds are unchanged.

## Before building

1. Set up an active Apple Developer Program membership. Create the HintDrop app
   record in App Store Connect if it does not already exist. Sign in through
   Apple directly for credentials or two-factor prompts; do not share them.
2. Set up two public HTTPS hostnames you control: one for the API and one for
   the invite landing page. For the API, use a Cloudflare Tunnel or another
   HTTPS proxy that can reach the TrueNAS backend. Keep the NAS UI,
   `/admin/`, and `/admin/api/` off the public routes. The existing private
   Tailscale route keeps working for administration. Serve the web app’s full
   invite handoff from the public web hostname at `/invite/`. The tester
   build must not point to a NAS LAN or Tailscale address.
3. In the HintDrop EAS project’s **preview** environment, set
   `EXPO_PUBLIC_HINTDROP_API_ORIGIN`, `EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN`,
   `EXPO_PUBLIC_HINTDROP_SUPABASE_URL`, and
   `EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY`. Use the matching beta
   database/auth project. These values are embedded in the app. Never include
   a Supabase secret key, database password, TLS private key, or admin secret.
4. Test on cellular with Tailscale off: sign up, sign in, upload gift and profile
   photos, and open a real invite from Messages. Also verify the wishlist text
   export opens in the iOS share sheet. Run release preflight after setting the
   EAS variables:

   ```sh
   eas env:exec preview 'node scripts/check-testflight.mjs'
   ```

The preflight checks connectivity and unauthenticated public routes, not the
full iPhone workflow. The build profile also refuses private hosts, missing
settings, and a dirty Git checkout. Review and commit your source before building.

## Build, upload, and test

```sh
eas build --platform ios --profile testflight
eas submit --platform ios --profile testflight --latest
```

Authenticate with the Apple team when EAS prompts you to set up signing or
submission. If more than one account/build could match, select the specific
HintDrop build in EAS instead of using `--latest`. Check that it appears in
**App Store Connect → HintDrop → TestFlight** after Apple processes the upload.
Uploading does not publish the app.

Test on the owner’s iPhone first. Then add the build to a small external group,
supply beta contact and review information and a test account if Apple needs
one, and submit for TestFlight beta review. Invite test users by email after
approval instead of creating a public sign-up link. Keep Microsoft and Google
out of this initial iOS beta; revisit Apple’s login requirements before adding
third-party providers.

- [Expo TestFlight setup](https://docs.expo.dev/submit/testflight/)
- [Apple external testing](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers)
- [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)
