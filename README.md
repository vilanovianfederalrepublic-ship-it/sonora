# Sonora — Cloudflare Pages music site

A responsive music-listening site with a shared track library, username/password accounts, per-account playlists, and track comments. The five supplied MP3s are included in `public/audio/`.

## What's included

- HTML/CSS/JavaScript frontend with an audio player, seek bar, volume, search, and next/previous controls
- Cloudflare Pages Functions API
- Cloudflare D1 schema for users, sessions, playlists, and comments
- PBKDF2-SHA-256 password hashing (210,000 iterations), random session tokens stored as SHA-256 hashes, and HttpOnly/Secure/SameSite cookies
- Escaped comment rendering and server-side input validation
- Music credits section in the site

## Deploy to Cloudflare

You need a Cloudflare account and Node.js installed. From this folder:

1. Install Wrangler:

   ```bash
   npm install
   npx wrangler login
   ```

2. Create the D1 database:

   ```bash
   npx wrangler d1 create sonora-db
   ```

   Copy the returned database ID into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

3. Create the tables:

   ```bash
   npx wrangler d1 execute sonora-db --file=./schema.sql
   ```

4. Test locally:

   ```bash
   npm run dev
   ```

5. Deploy:

   ```bash
   npm run deploy
   ```

   Wrangler will provide the deployed `*.pages.dev` address. You can attach a custom domain from the Cloudflare dashboard under **Workers & Pages → your project → Custom domains**.

For a Pages project created in the dashboard instead, connect this folder's Git repository, set the build command to blank (or `exit 0`) and the output directory to `public`. Add the D1 binding named `DB` under **Settings → Functions → D1 database bindings**, pointing it at `sonora-db`. Apply `schema.sql` to that database using the D1 command above.

## Important before making it public

- **Music rights:** The site includes the audio files supplied in this chat. Supplying a file does not establish permission to publicly stream or redistribute it. In particular, verify you have the necessary rights for **Alan Walker — The Spectre** before deploying the site publicly. The other tracks are labelled as NCS releases based on their supplied filenames/metadata; follow the current NCS attribution and usage terms for each release. If you cannot verify permission, remove the relevant MP3 from `public/audio/` and its entry from `tracks` in `public/app.js`.
- This starter has no password-reset flow, email verification, moderation dashboard, or per-user comment deletion. Add those before using it as a large public community.
- Add Cloudflare Turnstile or suitable rate limiting/WAF rules to reduce automated sign-up and comment spam. Consider setting D1 backup/retention policies.
- The player and public track files are intentionally accessible without an account. Accounts are required for playlists and comments.
- The site is free to use; there are no payments or subscriptions in this starter.

## Credits

- **The Spectre** — Alan Walker (user-supplied audio; public hosting rights must be verified)
- **Heroes Tonight** — Janji, featuring Johnning (NCS release)
- **Feel Good** — Syn Cole (NCS release)
- **Sky High** — Elektronomia (NCS release)
- **Blank** — Disfigure (NCS release)

NCS: https://ncs.io/

The track metadata and credits are based on the supplied audio file names/ID3 tags. Confirm the exact credit wording and license requirements with the relevant rights holders before public distribution.
