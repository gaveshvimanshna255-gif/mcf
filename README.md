# MovieMania LK

Static website + Vercel Edge Functions. Admin auth uses Firebase Auth and Firebase Realtime Database.

## Run locally

Requires Node 18+ and the Vercel CLI (installed as a dev dependency).

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the local env file. If you already have a filled `.env`, copy it:

   ```bash
   copy .env .env.local
   ```

   Otherwise start from the template and fill in the values:

   ```bash
   copy .env.example .env.local
   ```

   Minimum needed for the site + admin to work:
   - `FIREBASE_API_KEY`, `FIREBASE_DB_URL` — Firebase Auth web key and RTDB URL.
   - `ADMIN_SECRET`, `ADMIN_PASSWORD` — token signing secret and first-time setup key.
   - `TMDB_TOKEN` — TMDB metadata proxy.
   - `FIREBASE_SERVER_EMAIL`, `FIREBASE_SERVER_PASSWORD` — dedicated Firebase account used for server-side `admin/**` writes. Without these, RTDB rules must allow the API key to write those paths locally.
   - Optional: `SUPABASE_URL` / `SUPABASE_SECRET_KEY` (uploads), `DATABASE_URL` (bot files), `CHAMA_KEY`.

3. Start the dev server:

   ```bash
   npm run local
   # or: npx vercel dev
   ```

   Do **not** name this script `dev` — Vercel uses `package.json`'s `dev` script as its Development Command, so a `dev` script that runs `vercel dev` causes a recursion error.

   If the error persists, open Vercel Dashboard → Project Settings → Build & Development Settings and clear **Development Command** (it must not be `vercel dev`).

   The first run may ask you to link a Vercel project — choose the existing MovieManiaLK project or skip/create a local one.

4. Open:

   - Public site: http://localhost:3000/
   - Admin login: http://localhost:3000/admin/
   - New admin shell: http://localhost:3000/admin/app.html
   - Team & roles: http://localhost:3000/admin/team.html

## First Owner (environment variables)

There is **no first-time setup form** in the admin UI. The first Owner is created automatically on the first login attempt from environment variables:

- `ADMIN_EMAIL` (or `OWNER_EMAIL`) — Owner's email
- `ADMIN_PASSWORD` (or `OWNER_PASSWORD`) — Owner's initial password
- `ADMIN_NAME` — optional display name (default `Owner`)

Set these in `.env.local` (local) or Vercel → Environment Variables (production), then open `/admin/` and sign in with that email/password. After login you land in the new admin shell; add Admins/Subbers under **Team & roles** (temporary password shown once) and enable TOTP there.

Keep `ALLOW_LEGACY_ADMIN_LOGIN=false` after the Owner exists (locally you may leave it `true` for recovery).

## Roles, permissions and movie approvals

- **Owner** — full access. Cannot be restricted. Only Owners can open Site Settings, manage the Team, change roles, approve submissions and publish directly.
- **Admin** — every Admin feature is enabled when the account is created. The Owner can open **Team & roles → Permissions** and switch individual features on/off, or use a preset (Full access, Content manager, Moderator, Subtitle reviewer, Read only, None). Changes apply on the Admin's next request; no re-login is needed.
- **Subber** — fixed subtitle-uploader role. Admin permissions do not apply to Subbers.

Permissions are enforced on the server (`api/_lib/rbac.js` → `guard()`), not just hidden in the UI. Settings and Team management are never grantable to an Admin.

**Movie / TV approval workflow**

1. An Admin saves a movie → it goes to `movieDrafts/` with status **NEEDS APPROVAL**. Nothing is published to the live site.
2. An Owner or **another** Admin opens **Manage** and clicks Approve or Reject. Self-approval is blocked.
3. Approved titles move to `movies/`. The Manage list shows the submitter, the approver and the status: **PUBLISHED**, **NEEDS APPROVAL** or **SCHEDULED** (a future `scheduledAt` still hides a title from the public site).
4. Owners publish directly; the `catalog.publish` permission is Owner-only.

The RTDB rules template now denies direct browser writes to `movies/` and all direct access to `movieDrafts/`. Deploy the rules with the server account UID, otherwise writes will fail. Bulk stats reset / clear-catalog buttons are Owner-only.

## Tests

```bash
npm test
```

## Deploy

```bash
npm run deploy
```

Set the same environment variables in Vercel → Settings → Environment Variables, deploy `firebase/database.rules.json` with the server account uid, and follow `plans/phase4-hardening-launch.md` for the launch checklist and runbook.
