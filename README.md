# ConnectChat

A WhatsApp-inspired, mobile-first, one-to-one chat web app.
**Stack:** plain HTML/CSS/JS · Supabase (Auth, PostgreSQL, Realtime) · GitHub Pages + GitHub Actions. No build step.

## Features
Email/password signup with **email verification link and resend** · login · unique usernames & editable profile · search users and start private chats · real-time messaging · history stored in the database · timestamps, unread counts, online status, last seen, typing indicator, read receipts (✓ sent, ✓✓ blue = read) · conversation list with latest-message preview · **WhatsApp-style composer: emoji, 📎 files, 📷 camera, 🎤 voice notes (tap mic to record, tap the green button to send), photos, videos, audio and files (up to 10 MB)** · per-message menu: copy, **delete for me**, **delete for everyone** · delete a chat (for you only) · **profile photo (DP)** · **stories (text / photo / video, visible 24 hours, with a viewers list)** · light/dark theme · loading, error and empty states · installable PWA.

## Files
| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | The app |
| `config.js` | **You edit this**: Supabase URL + public key |
| `schema.sql` | Tables, indexes, constraints, RLS policies, functions, realtime |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | PWA |
| `.github/workflows/deploy.yml` | Deploys to GitHub Pages |

## Security model (what is and isn't protected)
- **Row Level Security is on** for `profiles`, `conversations`, `messages`.
- Only participants can read a conversation or its messages. Non-participants get zero rows.
- Inserting a message requires `sender_id = auth.uid()` **and** membership in that conversation — enforced by the database, so a modified client can't spoof senders.
- Conversations can only be created through the `start_conversation` function (no direct inserts). Read receipts only through `mark_read`. Messages can't be edited at all.
- Media files live in a **private** Storage bucket (`chat-media`). Only the two chat participants can read them (short-lived signed links), and only the uploader can delete. File types are restricted (no SVG/HTML/scripts), 10 MB max.
- **Profile photos** live in a public `avatars` bucket (anyone with a photo's URL can open it, like most apps' DPs); only you can upload/delete files in your own folder.
- **Stories** are stored in a private `story-media` bucket. A story is visible to you and to your *contacts* = people you have exchanged at least one message with. Because anyone can message anyone in this app, this is not a strong privacy barrier. Only you can delete your story; viewers are recorded so you can see who watched.
- "Delete for me" on a message only hides it from your view (`message_hides` table). Only the sender can "delete for everyone".
- Only the sender can delete a message for everyone. "Delete chat" hides history **for you only**; the other person keeps theirs.
- The browser uses only the **public** key. Never put a secret / service-role key in `config.js` (the deploy workflow refuses to deploy if it spots one).
- **Not end-to-end encrypted.** Traffic uses HTTPS/WSS and Supabase encrypts storage, but message text is readable in the database by the project owner. Don't send secrets.
- Presence (online status) uses a shared Realtime channel, and typing events use a per-conversation channel named after the unguessable conversation ID. These carry **no message text** but are not RLS-protected. Message content itself is fully RLS-protected.
- Usernames and "about" text are visible to all logged-in users (needed for search). Emails are **not** exposed.

## Setup — every step you must do yourself
All of this works from a phone browser. Use "Desktop site" if a page looks cramped.

### 1. Create the Supabase project
1. Sign up at <https://supabase.com> → **New project**. Pick a name, a strong database password (save it), and the region nearest your users.
2. Wait about 2 minutes for it to finish provisioning.

### 2. Run the schema
1. Open the project → **SQL Editor** → **New query**.
2. Open `schema.sql`, copy **all** of it, paste it in, tap **Run**. You should see "Success. No rows returned."
3. Re-running it later is safe.

### 3. Configure Authentication
1. **Authentication → Sign In / Providers → Email**: make sure Email is enabled.
2. **For testing, turn OFF "Confirm email".** Supabase's built-in email sender allows only a few emails per hour, so confirmation emails will block you from creating two test accounts. For production, turn it back on and configure custom SMTP.
3. **Authentication → URL Configuration**: set **Site URL** to your GitHub Pages address (step 5 tells you what it is, e.g. `https://YOURNAME.github.io/connectchat/`) and add the same address under **Redirect URLs**. Do this after step 5 if you don't know it yet.
4. Realtime: leave **Project Settings → Realtime → "Allow public access"** at its default (on). Typing/online indicators use public channels.

### 4. Get your public key and edit `config.js`
1. **Project Settings → API Keys** (or **Data API**). Copy the **Project URL** (`https://xxxx.supabase.co`).
2. Copy the **publishable key** (`sb_publishable_...`). If it gives 401 errors, use the **anon** key from the "Legacy API keys" tab instead. Both are safe for browsers.
3. **Never copy the `secret` or `service_role` key.**
4. In your GitHub repo (step 5), open `config.js` → pencil icon → replace `YOUR-PROJECT-REF.supabase.co` URL and `YOUR-PUBLISHABLE-OR-ANON-KEY` → **Commit changes**.

### 5. Deploy on GitHub Pages
1. Sign in at <https://github.com> → **New repository**. Name it `connectchat`, set it **Public** (free Pages requires this), tick **Add a README**, create it.
2. Upload the files: **Add file → Upload files**, select `index.html`, `styles.css`, `app.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `schema.sql`, `README.md`. Commit to `main`. (Uploading from a phone can't pick folders, so the files are flat on purpose.)
3. Add the workflow: **Add file → Create new file**, type the name `.github/workflows/deploy.yml` (typing `/` creates the folders), paste the contents of `deploy.yml`, commit.
4. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
5. Open the **Actions** tab. The "Deploy ConnectChat" run starts on each push to `main` (use **Run workflow** if needed). When it is green, your site is at `https://YOURNAME.github.io/connectchat/`.
6. Go back to step 3.3 and enter that URL in Supabase if you hadn't yet.
7. If the workflow fails with "Edit config.js…", you haven't replaced the placeholders yet (step 4.4).

To update the app later, edit a file in GitHub and commit. It redeploys automatically.

## Email verification link + "Resend verification email"
No custom SMTP and no template editing needed: the app uses Supabase's default "Confirm sign up" email (it contains a link).
1. **Authentication → URL Configuration**: set **Site URL** to your GitHub Pages address (with the trailing `/`) and add the **same address** under **Redirect URLs**. The link in the email sends people back here.
2. **Authentication → Sign In / Providers → Email**: turn **Confirm email ON** and Save.
3. **Authentication → Emails → Templates → Confirm sign up** must still contain `{{ .ConfirmationURL }}` (the default does).
4. Sign up with a real inbox → the app shows "We sent a verification link". Tap the link in the email (check spam) → the site opens and you're logged in. The **Resend verification email** button (60-second cooldown) sends a new link. Logging in with an unverified email shows the same screen.
5. **Limit to know about:** Supabase's built-in email sender allows only a few emails per hour for the whole project, so signups + resends are throttled (the app shows a clear message). For real users, add custom SMTP later (Authentication → Emails → SMTP Settings).
With Confirm email OFF the app skips this screen and logs in directly (good for quick testing).

## Stories, profile photo and the 📎 menu
- **Profile photo:** tap your avatar (top-left) → **Change photo**. The photo is cropped to a square and resized automatically.
- **Stories:** the strip under the title shows **My story** (tap **+** to add) and your contacts' stories (green ring = unseen). Add a **Text** story (pick a background colour), a **Photo / video**, or use the **Camera**. In the viewer: tap right = next, tap left = back, 🗑 deletes your story, **👁 N** shows who viewed it.
- **Sending a PDF/document:** tap 📎 → **Document** (PDF, Word, Excel, PowerPoint, text, zip). **Photos & videos** and **Audio file** are in the same menu; 📷 is the camera.
- Expired stories are hidden automatically after 24 hours and your own expired stories/files are cleaned up when you open the app. Optional (Supabase **SQL Editor**) to also clean up server-side if the owner never returns:
  `select cron.schedule('purge-stories', '0 * * * *', $$ delete from public.stories where expires_at < now() - interval '1 hour' $$);` (needs the *pg_cron* extension enabled under Database → Extensions; files of such rows stay in storage unless removed from the Storage page).

## Forgot password
Login screen → **Forgot password?** → enter email → **Send reset link**. The email link opens the app on a **Set new password** screen; after saving you're logged in. Needs the same Supabase settings as email verification (Authentication → URL Configuration: Site URL + Redirect URL = your GitHub Pages address). The default "Reset password" email template works as is. These emails also use Supabase's built-in sender, so the "few emails per hour" limit applies.

## Upgrading an existing install (media + delete-for-me)
1. Re-run the **whole updated `schema.sql`** in the SQL Editor (it is safe to re-run; your data is kept).
2. Replace `index.html`, `styles.css`, `app.js`, `sw.js` in your repo with the new versions and commit. (Re-running `schema.sql` is required for stories and profile photos too.)
3. Close and reopen the app once so the new service worker loads.

## Test with two separate accounts
You need two independent sessions: a normal browser tab **and** a private/incognito tab (or two different browsers, or two devices).

1. **Session 1:** open the site → **Sign up** → email `alice@example.com`, username `alice`, password ≥ 8 chars.
2. **Session 2 (private tab):** sign up as `bob` with another email (e.g. `bob@example.com`; it doesn't need to be a real inbox if Confirm email is off).
3. In Session 1 tap **✚**, type `bo`, tap **bob**. A chat opens.
4. Send "hello". In Session 2 the chat **appears with an unread badge (1)** and the message arrives without refreshing.
5. In Session 2 open the chat: Session 1's tick turns **✓✓ blue** (read).
6. Type in Session 2 without sending: Session 1 shows **typing…**.
7. Both header areas show **online**. Close Session 2: Alice sees **last seen …** within about a minute.
8. Reply from Bob, log Alice out, log back in: history is still there.
9. Tap a message you sent → **Delete for everyone**: it disappears on both sides instantly.
10. Tap 🗑 in a chat → deletes it for you only. Bob still has his copy; if he messages again, it reappears for Alice with only new messages.
11. **Media:** tap 📎 (or 📷), pick a photo, add an optional caption, then **tap the green button to send**. For a voice note tap the green mic, speak, then tap the green button again. Bob sees the image; tap it to open full size. Try a PDF (shows as a file card with Download).
12. **Message menu:** tap any message (or its ⌄). Try *Delete for me* (only your side loses it) and *Delete for everyone* (disappears for both, and the file is removed from storage).
13. Turn on airplane mode: the yellow offline banner appears and sending is disabled. When back online, it resyncs.
14. Profile (tap your avatar): change display name/username. Try Bob's username to see the "taken" error.
15. 🌓 toggles light/dark theme.
16. **Security check (optional):** in Supabase **Table Editor**, each of `profiles`, `conversations`, `messages` should show "RLS enabled". In **SQL Editor** run `select tablename, policyname, cmd from pg_policies where schemaname = 'public';` to review the policies.

## Install as an app (PWA)
Chrome on Android: **⋮ → Add to Home screen / Install app**. The service worker caches only the app shell (screens, scripts, styles) so it opens quickly. **Sending and receiving messages requires an internet connection**; the app shows an offline banner and disables sending when disconnected. API responses and messages are never cached.

## Troubleshooting
| Symptom | Fix |
|---|---|
| "Setup needed" screen | `config.js` still has placeholders, or the Supabase script is blocked |
| "Could not load your profile" | `schema.sql` wasn't run, or ran with errors; re-run it |
| 401 / "Invalid API key" | Wrong key or URL; try the legacy `anon` key |
| Signup says check email | Disable **Confirm email** (step 3.2) |
| Messages only appear after refresh | Re-run `schema.sql` (it adds `messages` to the realtime publication); check the Realtime service isn't paused |
| Media won't send | The red message at the bottom now says why. Most often `schema.sql` wasn't re-run. Check with: `select (select count(*) from information_schema.columns where table_name='messages' and column_name='media_path') as media_col, (select count(*) from storage.buckets where id='chat-media') as bucket, (select count(*) from pg_policies where schemaname='storage' and policyname like 'chat media%') as storage_policies;` → expected `1, 1, 3` |
| "mime type … is not supported" / upload error | The file type isn't in the allowed list, or `schema.sql` (bucket policies) wasn't re-run |
| Old version still shows after deploy | Close and reopen the app (service worker updates on next load), or clear site data |
| Actions run fails at "Pages" step | Settings → Pages → Source must be **GitHub Actions** |
| Free project paused | Supabase pauses inactive free projects after about 1 week; open the dashboard and restore |

## Known limitations
- Media limit is 10 MB per file; photos are auto-resized before upload. No voice-note recorder yet (audio files can be sent). No video/image compression for video.
- 4000-character limit per message text.
- Online status and typing are best-effort; "last seen" can lag up to about a minute.
- No push notifications when the app is closed.
- Not end-to-end encrypted (see Security).
