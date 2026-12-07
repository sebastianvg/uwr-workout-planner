# Malaga 27 Gym Plan

Gym program and weight tracker for the Australian underwater rugby team's road to the World Cup in Malaga (May 2027). It follows the coach's 18-week plan: Test, Accumulation, Transformation, Realisation, Tapering.

- Static site for **GitHub Pages**. No build step, no server.
- **Offline-first**: everything saves on the phone instantly and syncs to **Supabase** when signed in and online.
- **Sign in with Google**. Each player only ever sees their own data (row-level security).
- Exercise guides: short technique cues for every exercise.

## Files

| Path | What it is |
|---|---|
| `index.html` | Page markup and styles |
| `config.js` | Supabase URL and publishable key (both public) |
| `js/data.js` | Plan data: phases, weekly numbers, exercises, coach workouts, cues |
| `js/app.js` | UI |
| `js/store.js` | Offline-first storage and Supabase sync |
| `js/vendor/supabase-2.119.2.js` | supabase-js browser build (MIT), served from the repo |
| `supabase/schema.sql` | Tables, triggers and security rules |

## Setup

### 1. GitHub Pages
1. Push this folder to a GitHub repo (public, or private on a plan that allows Pages).
2. Repo **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Your app is at `https://<user>.github.io/<repo>/`.

### 2. Supabase
1. Create a project (free plan). Region: **Sydney** is closest to the team.
2. **SQL Editor → New query**, paste `supabase/schema.sql`, **Run**.
3. **Google Cloud** (console.cloud.google.com): create a project, then **Google Auth Platform**:
   - **Branding**: app name, support email; **Audience**: External, then **Publish app** so any Google account can sign in.
   - **Clients → Create client → Web application**:
     - Authorized JavaScript origins: `https://<user>.github.io`
     - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback`
4. **Supabase → Authentication → Sign In / Providers → Google**: enable, paste the Client ID and Client secret, save.
5. **Authentication → URL Configuration**: **Site URL** = your Pages URL, and add `https://<user>.github.io/<repo>/**` under **Redirect URLs**.
6. **Project Settings → API**: copy the **Project URL** and the **anon public** key into `config.js`. Commit and push.

Supabase pauses free projects after a long period without activity. Regular use during the season keeps it awake. If it pauses, restore it from the dashboard: the data is kept, and the app keeps working on the phone in the meantime.

### 3. Move teammates from the Claude artifact version
In the old app: **Settings → Export backup**. In the new app: sign in, then **Settings → Import backup**. The import adds the sessions and tests, replaces the plan settings, and uploads everything.

## How sync works
- Every change is saved to `localStorage` and added to an outbox.
- When signed in and online, the outbox is pushed (upsert), then changes since the last sync are pulled (by the server's `synced_at`).
- Conflicts: newest `updated_at` wins, enforced in the database by a trigger, so an older edit from another device can't overwrite a newer one.
- Deletes are soft (`deleted = true`) so they reach every device.
- The first sign-in on a phone moves anything saved before signing in into the account.

## Run locally
```bash
python3 -m http.server 8000
# open http://localhost:8000
```
With `config.js` left empty, the app runs in phone-only mode.
