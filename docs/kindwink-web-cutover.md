# Kindwink web cutover

The front end uses **Kindwink** and creates new invite links on
`https://kindwink.denverandkylan.com`. Existing invite links and native callbacks still
work. Do not rename the Supabase project, EAS project, app bundle ID, URL
scheme, NAS app, or API hostname for this rebrand.

Before publishing:

1. Use the existing `denverandkylan.com` Cloudflare zone and the
   `hintdrop-web` Worker. Do not remove the old custom domain.
2. In Supabase **Authentication → URL Configuration**, add
   `https://kindwink.denverandkylan.com` (no trailing slash) to the redirect allowlist. Keep the old beta origin
   and existing development/native redirects. The same Supabase project still
   handles the Google OAuth callback. Use the new URL as Supabase's site URL only
   after verifying both sign-in flows and invite links.
3. Add the new custom domain to the existing Worker and verify that it
   serves the current beta over HTTPS. A version-only deploy does not add a
   custom domain: use the Workers dashboard or
   `wrangler triggers deploy --config deploy/cloudflare/wrangler.jsonc`.
   Then promote the changelog, build and publish the Kindwink version.
   After verifying the new host, enable the temporary Cloudflare redirect
   from the old host. It keeps paths and query strings, and leaves OAuth
   callbacks and bundled assets on the old host alone.
4. Verify fresh email and Google sign-in on the new host, an existing
   `/invite/#invite=…` link on the old host, an invite copied from the new
   host, and the favicon/home-screen icon. Testers moving to the new host
   sign in again because browser sessions are scoped to the old host.
5. Upload the updated templates in `supabase/templates` to Supabase Auth
   in the project dashboard. Leave the existing sender address and SMTP
   configuration intact. Update the digest's display name separately.
   The backend image only needs updating to change a few branded API messages.
