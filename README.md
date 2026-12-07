# Malaga 27 Gym Plan

Gym program and weight tracker for the Australian underwater rugby team's road to the World Cup in Malaga (May 2027). It follows the coach's 18-week plan: Test, Accumulation, Transformation, Realisation, Tapering.

- Static site for **GitHub Pages**. No build step, no server.
- **Offline-first**: everything saves on the phone instantly and syncs to **Supabase** when signed in and online.
- Sign-in with an **emailed 6-digit code**. Each player only ever sees their own data (row-level security).
- Exercise guides: technique cues, public-domain start/finish photos, and live **ExerciseDB** GIFs (free API, no key) once matched.

## Files

| Path | What it is |
|---|---|
| `index.html` | Page markup and styles |
| `config.js` | Supabase URL and anon key, ExerciseDB address (all public) |
| `js/data.js` | Plan data: phases, weekly numbers, exercises, coach workouts, cues |
| `js/app.js` | UI |
| `js/store.js` | Offline-first storage and Supabase sync |
| `js/gifs.js` | ExerciseDB GIFs and the matching screen (`#gifs`) |
| `js/vendor/supabase-2.119.2.js` | supabase-js browser build (MIT), served from the repo |
| `gif-map.json` | Which ExerciseDB exercise matches each of ours (filled in via `#gifs`) |
| `img/` | Start/finish photos from Free Exercise DB (public domain, Unlicense) |
| `supabase/schema.sql` | Tables, triggers and security rules |

## Setup

### 1. GitHub Pages
1. Push this folder to a GitHub repo (public, or private on a plan that allows Pages).
2. Repo **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Your app is at `https://<user>.github.io/<repo>/`.

### 2. Supabase
1. Create a project (free plan). Region: **Sydney** is closest to the team.
2. **SQL Editor → New query**, paste `supabase/schema.sql`, **Run**.
3. **Authentication → Sign In / Providers → Email**: enabled (default).
4. **Authentication → URL Configuration**: set **Site URL** to your Pages URL, and add the same URL under **Redirect URLs**.
5. **Authentication → Emails → Magic Link** template: add the code so players can type it in the app, for example:
   ```html
   <h2>Your sign-in code</h2>
   <p>Enter this code in the app: <strong>{{ .Token }}</strong></p>
   <p>Or tap this link on the phone you use for the app: <a href="{{ .ConfirmationURL }}">Sign in</a></p>
   ```
   Typing the code is the reliable option. On iPhone the link can open in a different browser from the one the app runs in.
6. **Project Settings → API**: copy the **Project URL** and the **anon public** key into `config.js`. Commit and push.

Supabase's built-in email sender only allows a small number of emails per hour. If many teammates sign in on the same day, set up custom SMTP (**Authentication → Emails → SMTP Settings**), for example with a free Resend or Brevo account.

Supabase pauses free projects after a long period without activity. Regular use during the season keeps it awake. If it pauses, restore it from the dashboard: the data is kept, and the app keeps working on the phone in the meantime.

### 3. Match the GIFs
1. Open `https://<user>.github.io/<repo>/#gifs` (teammates never see this screen).
2. For each exercise the app suggests an ExerciseDB GIF found by name. Tap **Correct**, look at the **Next suggestion**, change the search words, or choose **No good GIF**.
3. Progress is saved in your browser, so you can stop and continue later.
4. **Download gif-map.json**, replace the file in the repo, commit and push.

Exercises without a GIF keep the photos (if any) and the technique cues. If ExerciseDB is unreachable, the guide falls back to the photos.

### 4. Move teammates from the Claude artifact version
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
