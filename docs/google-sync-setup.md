# Setting up Google sync

Google sync lets people sign in with their Google account so their settings and stats are
the same in every browser and on every device. It uses a free Firebase project: Firebase
handles the Google sign-in, and a Firestore database stores one small document per user.

The trainer works fine without this; sync simply doesn't appear until it's configured.
Setup takes about 10–15 minutes.

## 1. Create a Firebase project

1. Go to <https://console.firebase.google.com> and sign in with your Google account.
2. Click **Create a project** (or **Add project**), give it a name such as `pll-trainer`, and
   finish the wizard. Google Analytics isn't needed.

The free **Spark** plan is plenty: each sync is one read and at most one write.

## 2. Turn on Google sign-in

1. In the left menu: **Build → Authentication → Get started**.
2. On the **Sign-in method** tab choose **Google**, switch it on, pick a support email, and
   **Save**.

## 3. Create the database

1. **Build → Firestore Database → Create database**.
2. Pick a location close to you (this can't be changed later). If asked for an edition,
   choose **Standard**.
3. Start in **production mode**.
4. Open the **Rules** tab, replace everything with the contents of
   [`firestore.rules`](../firestore.rules) from this repo, and click **Publish**. These rules
   let each signed-in user read and write only their own data.

## 4. Register the web app and copy its config

1. Go to **Project settings** (gear icon) → **General** → **Your apps** → the web icon `</>`.
2. Give it a nickname (Firebase Hosting isn't needed) and click **Register app**.
3. It shows a `firebaseConfig` object. You need four of its values: `apiKey`, `authDomain`,
   `projectId` and `appId`.

These values aren't secret; they end up in the website's code anyway. Access to the data is
controlled by the rules from step 3.

## 5. Add the config to the app

For your own computer, copy `.env.example` to `.env.local` in the project folder and fill it in:

```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_APP_ID=1:1234567890:web:abc123
```

`.env.local` is ignored by git. Restart `npm run dev`, then go to **Settings → Google sync →
Sign in with Google**.

## 6. When you host the site

1. **Add the site's domain to Firebase:** **Authentication → Settings → Authorized domains →
   Add domain**, e.g. `yourname.github.io` or `your-app.vercel.app`. `localhost` is already
   on the list.
2. **Give the build the same four variables:**
   - **GitHub Pages** (using `.github/workflows/deploy.yml`): repository **Settings → Secrets
     and variables → Actions → Variables**, add `VITE_FIREBASE_API_KEY`,
     `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID`, then
     re-run the workflow.
   - **Vercel / Netlify / Cloudflare Pages:** add them as environment variables in the
     project's settings and redeploy.

## How it behaves

- On sign-in, this browser's data is merged with what's in the account: answers from both are
  kept (duplicates dropped), and the most recently changed settings win.
- After that it syncs a few seconds after changes, when you come back to the tab, and when the
  connection returns.
- Clearing or replacing your stats on one device carries over to the others; answers recorded
  after that are kept.
- Signing out leaves this browser's copy in place. **Delete cloud copy** removes the data from
  the account and signs out.

## Troubleshooting

| Message | Fix |
| --- | --- |
| The browser blocked the sign-in window | Allow pop-ups for the site and try again. |
| This site's address isn't on the Firebase project's list of authorised domains | Add the domain in step 6. |
| The cloud database refused the request | The Firestore rules from step 3 aren't published (or were changed). |
| Sync doesn't appear at all | The four `VITE_FIREBASE_*` values weren't set when the app was started / built. |
