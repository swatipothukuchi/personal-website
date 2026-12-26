# Home: a personal dashboard

A private website for running your life: your day, calendar, groceries, recipes, chores, money, notes and a few daily puzzles. It's yours alone. Your data lives in your own free Firebase project, and only your Google account can read it.

| Tab | What's on it |
|---|---|
| **Overview** | A hub: everything coming up in the next week, 2 weeks or month; bigger tasks broken into steps; bookmark groups (paste a whole tab group in at once); today's puzzles |
| **My day** | A daily list with nested items, an hour-by-hour schedule (type "3pm-6pm movie" and it lands on the schedule), tomorrow's list, and a "next 2 weeks" view. Dates you type become links you can add to the calendar |
| **Calendar and travel** | Events and trips (trips get a packing checklist), plus everything with a date from the other tabs. Click a day to add an event. Can copy events to Google Calendar |
| **Work** | Your own work to-dos, grouped by area |
| **Groceries and fridge** | What's in the fridge, freezer and pantry with use-by dates, and a shopping list |
| **Recipes** | Recipes and a weekly meal plan that can add what's missing to the shopping list |
| **Chores and laundry** | Repeating chores with due dates, a laundry-quarters counter, and "pause chores while I'm away" for trips |
| **Grad school** | Programs, statuses, interview dates and a checklist per program (handy for any application season, or ignore it) |
| **Finances** | A monthly budget from your paychecks and bills, spending log, and savings progress |
| **Someday list** | Long-term goals; star some to keep them on Overview |
| **Notes** | Notes with optional passphrase-locked private notes, a choice of animated backgrounds, and a Spotify corner |
| **Games** | Lily pads (a daily logic puzzle), Pour (color sorting) and Bio (a daily signaling-pathway puzzle and quiz) |

Settings and look has themes (seasons, light and dark), text size, backups, and Google Calendar.

---

## Set it up (about 30 minutes, once)

You'll need a Google account, a GitHub account and a computer. Everything here is free.

### 1. Get your own copy of the code

On GitHub, make your own copy of this repository (**Use this template**, or **Fork**), then on your computer:

```bash
git clone https://github.com/YOUR-NAME/YOUR-REPO.git
cd YOUR-REPO
npm install
```

You need [Node.js](https://nodejs.org) 20 or newer for `npm`.

Try it right away:

```bash
npm run dev
```

Open the address it prints. Without Firebase, everything is saved **in that browser only** (the header says so). Next you'll set up syncing across your devices.

### 2. Make your Firebase project

1. Go to <https://console.firebase.google.com> → **Create a project**. Any name works (e.g. `maya-home`). Skip Google Analytics. The free Spark plan is enough.
2. **Build → Authentication → Get started** → **Sign-in method** → turn on **Google**.
3. **Build → Firestore Database → Create database** → keep the ID `(default)` → **production mode** → pick a location near you.
4. **Project settings (gear icon) → General → Your apps → Web (`</>`)**: register an app (no hosting checkbox needed) and keep the config it shows.
5. In the code folder, copy `.env.example` to `.env.local` and fill in the `VITE_FIREBASE_…` lines from that config. Put your first name in `VITE_SITE_NAME` for the greeting.
6. Point the code at your project and upload the security rules (they make sure only your account can read your data):

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add            # pick your project, call it "default"
   firebase deploy --only firestore
   ```

   (This also writes your project ID into `.firebaserc`.)

Run `npm run dev` again and sign in with Google. You're syncing.

> If you used the site in browser-only mode first: **Settings and look → Download a backup** before step 5, then restore it after you sign in.

### 3. Put it online

Quickest, from your computer:

```bash
npm run deploy
```

Your site is now at `https://YOUR-PROJECT-ID.web.app`. Run that command again whenever you change something.

**Or deploy automatically from GitHub** (every push to `main` goes live in about 2 minutes, which is handy if you edit with Claude):

1. Firebase console → **Project settings → Service accounts → Generate new private key**. A JSON file downloads.
2. GitHub → your repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `FIREBASE_SERVICE_ACCOUNT`: paste the whole JSON file.
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`: the same values as in `.env.local`.
   - `VITE_SITE_NAME`: your first name (optional).
3. Delete the downloaded JSON file from your computer.

Until those secrets are added, the GitHub workflow builds the site and skips the deploy, so nothing fails. Pull requests also get a temporary preview link.

---

## Optional extras

### Google Calendar

Copies every event on the Calendar tab into your Google Calendar and keeps the copies up to date when you edit or delete them on the site. One way only: edits made in Google aren't copied back.

1. Open the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) page, choose your Firebase project at the top (same Google account) and click **Enable**.
2. On the site: **Settings and look → Google Calendar → Turn on**. If Google says the app isn't verified, click **Advanced → Go to …**: it's your own project.

Google's access lasts an hour. After that the Calendar tab shows **Reconnect Google Calendar** (one click).

### Spotify in Notes

The Notes tab can play your Spotify playlists. Open the **Music** box on the Notes tab and follow the steps there (you make a free Spotify developer app and paste its Client ID).

### Lab Bench (you can ignore this)

The Work tab can also connect to a lab-management app called Lab Bench through the `VITE_LAB_…` settings. It's for one specific lab; leave those lines blank and the Work tab just shows your own work to-dos.

---

## Your data

- It's stored under `users/<your account>/…` in your own Firestore. The rules in `firestore.rules` let only you read or write it.
- **Settings and look → Download a backup** saves everything to a file. Private notes stay scrambled in the backup.
- Private notes are encrypted with your passphrase on your device. If you forget the passphrase, they can't be recovered.
