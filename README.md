# 🔥 Braaicast

A mobile-first PWA that tells you the best days and times this week to braai, with the focus on wind.
Plain HTML/CSS/JS, no build step, no API keys. Forecast from [Open-Meteo](https://open-meteo.com/).

## What it does

- **Week view**: 7 days with score /10, best 3-hour window, max gust, sky, rain chance, temperature and sunset. The top 1–2 days are highlighted.
- **Day view**: hour-by-hour strip with a wind/gust chart, a sky tile (blue vs cloud), sun brightness, wind direction, rain, temperature and hourly score. Best window and golden hour (the last hour before sunset) are marked.
- **Locations**: search any town or suburb, use GPS, save several and switch. Default: Observatory, Cape Town.
- **Opening screen**: the logo's braai-o-meter sweeps to today's score, then says ja or nee with some fun copy for each rating (`js/intro.js`). Shows when the app opens on the Week page; tap to skip.
- **Shopping list**: braai baskets (Classic, Chicken, Wors & rolls, Fire kit), quick-add items, your own items, tick off. (Store specials links are built in but hidden for now: `SHOW_SPECIALS` in `js/shop.js`.)
- **Braai Quiz** (Play tab): a daily 10-question challenge with a leaderboard, and live rooms where friends join with a 4-letter code and play the same questions at the same time.
- **Notifications**: today's score each morning plus a heads-up 1–2 days before a great braai day.
- **Offline**: the app and the last forecast for each place are cached.
- Dark and light themes (follows your phone, or pick one under Alerts).

## The score

Each day's score comes from its **best 3-hour window between 11:00 and one hour after sunset**. Every hour is scored:

| Part | Weight | Rules |
|---|---|---|
| Wind | 40% | Gusts count 70%, average speed 30%. Under 15 km/h great, 15–25 ok, gusts over 30 poor |
| Sun & sky | 30% | Less cloud, higher score |
| Rain & temp | 30% | 20–28°C ideal; falls off below 20 and above 28 |

Two gates sit on top: rain chance over 40% nearly kills the hour, and gusts over 30 km/h scale the whole hour down (to about half at 50 km/h), so a sunny but howling southeaster day can't sneak a 7.
The logic lives in [`js/score.js`](js/score.js) if you want to tweak it.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy for free

### Option A: GitHub Pages (recommended: the notification job lives in the same repo)

1. Create a new repository on GitHub (e.g. `braai-weather`). On a free account Pages needs it to be **public**. The code holds no secrets: the private push key stays in `.secrets/`, which is git-ignored.
2. Push this folder:

   ```bash
   git remote add origin https://github.com/<you>/braai-weather.git
   git push -u origin main
   ```

3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `(root)` → Save**.
4. After a minute the app is live at `https://<you>.github.io/braai-weather/`.

### Option B: Netlify

Go to https://app.netlify.com/drop and drag this folder in, or connect the GitHub repo (publish directory `.`, no build command). `netlify.toml` is included.

### Option C: your own website (FTP, deploys automatically)

The app runs at `https://www.pierrejaakphotgraphy.co.za/braai/` from a `braai` folder inside `public_html`.
The `.htaccess` in that folder keeps WordPress out and serves the app's own files.

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) uploads the app over FTP (TLS) every time app files change on `main`:

1. In cPanel, open **FTP Accounts** and create an account (e.g. `braai`) whose **Directory** is `public_html/braai`. It can only reach that folder.
2. Add these repository **secrets**: `FTP_SERVER` (e.g. `ftp.pierrejaakphotgraphy.co.za`), `FTP_USERNAME` (the full name cPanel shows, like `braai@pierrejaakphotgraphy.co.za`) and `FTP_PASSWORD`.
3. Run **Actions → Deploy to website → Run workflow** once to test.

If the log shows a certificate error, set `FTP_SERVER` to the server name your host gives for FTP (cPanel shows it under *Configure FTP Client*). As a last resort, add the variable `FTP_VERIFY_CERT` = `no`.

### Add it to your home screen

- **iPhone (Safari)**: open the URL → **Share** → **Add to Home Screen**.
- **Android (Chrome)**: open the URL → ⋮ menu → **Install app** / **Add to Home screen**.

## Push notifications

### What each phone needs

| | iPhone | Android |
|---|---|---|
| Version | iOS / iPadOS **16.4 or newer** | Any recent Chrome, Edge, Firefox or Samsung Internet |
| Install | **Must be added to the Home Screen** and opened from there. Safari tabs can't receive web push | Works in the browser; installing is optional |
| Permission | Tap **Turn on** in the app's Alerts tab (iOS only allows the prompt after a tap) | Same |
| HTTPS | Required (GitHub Pages and Netlify provide it) | Required |

Two kinds of notification are built in:

1. **In-app (no setup)**: when you open the app, it shows today's score once a day. It only fires when you open the app.
2. **Real daily push for every player (free)**: a GitHub Actions job ([`.github/workflows/notify.yml`](.github/workflows/notify.yml)) runs every morning at **08:00 SAST**. When a signed-in player taps **Turn on** under Alerts on the **Me** tab, the app saves that phone's push address, its place and great-day setting in Firebase (`push/{uid}/{phone}`). The job reads them all, fetches each place's forecast once, scores it with the same code as the app, and sends Web Push to every phone. It runs even when the app is closed. Players can switch it off with "Morning braai alert" on the Me tab; signing out or deleting the account removes the phone too, and phones that drop the alert are removed automatically.

3. **Fun braai messages (same setup)**: a second job ([`.github/workflows/fun.yml`](.github/workflows/fun.yml)) runs every half hour from 10:07 to 17:37 SAST. Each phone gets three of those half hours a day, picked at random (at least an hour apart, different every day), with a cheerful message worded for that day's weather: hype on great days, wind tips on windy days, "plan the next braai" on rainy or poor days. The messages live in [`scripts/fun.mjs`](scripts/fun.mjs). Players switch them off with "Fun braai messages" on the Me tab. To try it: **Actions → Fun braai messages → Run workflow**, type `test`, and every phone gets one message now.

4. **Top Braaier of the week (same setup)**: [`.github/workflows/top.yml`](.github/workflows/top.yml) runs every Monday at 09:00 SAST. It adds up the stars other players gave each player's posts from the week before (Monday to Sunday; at least 3 ratings to win), saves the winner in Firebase (shown at the top of the Braais tab) and announces it by push. To peek at this week so far: **Actions → Top Braaier of the week → Run workflow**, type `preview` (nothing is saved or sent).

### Set up the daily push

1. On GitHub, open the repo's **Settings → Secrets and variables → Actions** and add these **secrets**:

   | Secret | Value |
   |---|---|
   | `VAPID_PUBLIC_KEY` | `publicKey` from `.secrets/vapid.json` (also in `js/config.js`) |
   | `VAPID_PRIVATE_KEY` | `privateKey` from `.secrets/vapid.json` (keep this private) |
   | `VAPID_SUBJECT` | `mailto:` plus your email, e.g. `mailto:you@example.com` |
   | `FIREBASE_SERVICE_ACCOUNT` | Firebase console → ⚙️ **Project settings → Service accounts → Generate new private key**. Open the downloaded file and paste its whole contents. This key can read and change the whole database: keep it only in this secret, never in the repo, and delete the downloaded file afterwards. |
   | `PUSH_SUBSCRIPTIONS` | Optional: extra push codes copied from the owner card (`#/alerts/owner`), for the `BRAAI_*` place. Phones already saved in Firebase are skipped here. |

2. Optional **variables** (same page, *Variables* tab): `APP_URL` (default `https://www.braaicast.co.za/`, so tapping the notification opens the right day), and for `PUSH_SUBSCRIPTIONS`/ntfy only: `BRAAI_LAT`, `BRAAI_LON`, `BRAAI_PLACE`, `GREAT_THRESHOLD` (default `8`).
3. Test it: **Actions → Daily braai notification → Run workflow**. The log says how many phones it sent to.

Good to know:
- GitHub can start scheduled jobs a few minutes late, and it pauses schedules in repos with no activity for 60 days. Any commit, or re-enabling the workflow under Actions, starts it again.
- New VAPID keys: `python3 scripts/vapid_keys.py`, then update `js/config.js` and both secrets. Every player then has to turn alerts on again.

### Even simpler alternative: ntfy

If you don't want to deal with home screen installs or push codes, install the free **ntfy** app ([iOS](https://apps.apple.com/app/ntfy/id1625396347) / [Android](https://play.google.com/store/apps/details?id=io.heckel.ntfy)), subscribe to a hard-to-guess topic name such as `braai-7f3k2q`, and add that name as the `NTFY_TOPIC` secret. The same GitHub job posts there too. ntfy topics are public to anyone who guesses the name, so don't use something obvious.

## Braai Quiz: leaderboard and live rooms (Firebase, free)

The daily quiz works solo out of the box. The leaderboard and live rooms need a small online database. They use Google Firebase on the free Spark plan, which never sleeps or bills you.

1. Go to https://console.firebase.google.com → **Create a project** (e.g. `braai-weather`). Google Analytics is not needed.
2. **Build → Authentication → Get started → Sign-in method:** enable **Google** and **Email/Password** (keep **Anonymous** on so players from before accounts can link their old scores). Everyone signs up before using the app; one account gets one daily quiz, on any device.
3. **Build → Realtime Database → Create database** → pick a location (e.g. Belgium `europe-west1`) → **Start in locked mode**.
4. In the database, open the **Rules** tab, replace everything with the contents of [`database.rules.json`](database.rules.json), and **Publish**.
5. **Project settings (gear) → Your apps → Web (`</>`)** → nickname `braai` → **Register app**. Copy the `firebaseConfig = { ... }` object.
6. Paste it into [`js/firebase-config.js`](js/firebase-config.js) (`export const FIREBASE_CONFIG = { ...the object... };`), commit and push. The deploy workflow puts it on your site.
7. **Authentication → Settings → Authorized domains → Add domain**: `www.pierrejaakphotgraphy.co.za` (and `pierrejaakphotgraphy.co.za`).

The config values are public by design. The rules decide what anyone can do: one daily score per player, scores capped, room fields only writable by the room's host, and each player can only answer once per question.

How it plays:
- **Daily challenge**: the same 10 questions for everyone each day (no repeats until the bank of 106 questions is used up). Each question has 15 seconds: 50 points for a right answer, plus up to 50 more for speed. Max 1000.
- **Live room**: tap **Start a game**, then share the code or invite link (WhatsApp share). The host taps **Start**. The game moves on when everyone has answered or time runs out, shows the answer and scores, then the next question. **Play again** keeps everyone in the same room.

Add or change questions in [`js/quiz-data.js`](js/quiz-data.js) (the first answer is always the right one; answers are shuffled when shown).

### Accounts and privacy

- The sign-up screen (Google, or email and password) covers the app until someone is signed in and has a name. A phone that's signed in opens straight away, even offline.
- The **Me** tab has the account card: change your name, sign out, or delete your account. App stores require in-app account deletion. Deleting removes the profile and account and renames that player's past daily scores to "Former braaier".
- The privacy note is at `#/privacy` and on the sign-up screen. Set `CONTACT_EMAIL` in `js/config.js` to show a contact address.
- Email *link* sign-in isn't used: Firebase's free plan sends only 5 sign-in links a day.

## Files

```
index.html              app shell
css/app.css             styles (fire & sunset, dark/light)
js/app.js               views, routing, locations, notifications
js/score.js             braai score engine (shared with the push job)
js/api.js               Open-Meteo forecast + geocoding
js/shop.js              shopping list
js/play.js              Braai Quiz: daily challenge, leaderboard, live rooms
js/quiz-data.js         quiz questions
js/backend.js           Firebase (loaded only when configured)
js/account.js           sign-up screen, account card (change name, sign out, delete account), privacy note
js/push.js              saves this phone's alerts (push address, place, morning/fun settings) in Firebase
scripts/fun.mjs         fun braai messages: the wording, and each phone's three random times a day
js/photo.js             photos on posts: shrinks them on the phone, loads them as you scroll
js/tips.js              Braais tab: what's on your braai (photos) and recipes, star ratings, comments, reports (owner sees and removes them)
js/top.js               Top Braaier scoring, shared by the Braais tab and scripts/top.mjs (the weekly job)
js/install.js           "Put Braaicast on your home screen" card (iPhone steps, Android install button)
js/firebase-config.js   your Firebase web config
database.rules.json     Firebase database security rules
js/store.js             localStorage
js/config.js            default location + public push key
sw.js                   service worker (offline + push)
scripts/notify.mjs      daily push sender (GitHub Actions)
scripts/vapid_keys.py   generate push keys
```
