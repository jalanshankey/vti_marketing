# GitHub & Vercel Deployment Guide — VTI MIS

This repository is configured to run in **both** environments:

- **Vercel (Serverless API + Static Vite Frontend)** — uses `vercel.json`, `api/index.ts`, and `npm run build:web`.
- **Node.js / Cloud Run (Full-stack Express + WebSocket)** — uses `server.ts`, `npm run build`, and `npm start`.

Both share the same Express backend routes defined in `server/app.ts`.

---

## 1. Upload the Code to GitHub

1. Use the GitHub export/sync button in AI Studio **or** push manually from your terminal:
   ```bash
   git init
   git add .
   git commit -m "Initial VTI MIS commit with Vercel support"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. Verify the following are **not** committed (already listed in `.gitignore`):
   - `node_modules/`
   - `dist/`
   - `.env*` (keep `.env.example`)
   - `.vti-config.json` (contains your local spreadsheet ID/branding config)
   - `.vercel/`

> Note: `firebase-applet-config.json` contains standard client-side Firebase Web SDK identifiers (safe in frontend bundles). Never commit server secrets, service account JSON keys, or OAuth client secrets.

---

## 2. Deploy on Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Vercel automatically detects `vercel.json`:
   - **Install Command**: `npm install`
   - **Build Command**: `npm run build:web`
   - **Output Directory**: `dist`
   - **Serverless API**: `api/index.ts` handles all `/api/*` requests.
3. Under **Environment Variables**, add:

| Variable | Value | Required on Vercel |
|---|---|---|
| `GOOGLE_SPREADSHEET_ID` | Your VTI Master Google Sheet ID (the long ID in the Sheet URL between `/d/` and `/edit`) | **Yes** (otherwise the sheet resets on cold start) |
| `VTI_ADMIN_EMAIL` | Your initial Administrator Google email (e.g. `jalan.shankey@gmail.com`) | Recommended |
| `NODE_ENV` | `production` | Recommended |
| `VITE_USE_SAME_ORIGIN_AUTH_PROXY` / `VITE_FIREBASE_AUTH_DOMAIN` | Leave unset to use Firebase's default `firebaseapp.com` domain with popup sign-in (zero redirect URI setup required). Only set `VITE_USE_SAME_ORIGIN_AUTH_PROXY=true` and `VITE_FIREBASE_AUTH_DOMAIN=<your-vercel-hostname>` if you want first-party redirect auth **and** have added `https://<your-vercel-hostname>/__/auth/handler` to the exact OAuth client used by Firebase Auth. | Optional |

4. Click **Deploy**. After deployment, copy your production URL (e.g. `https://your-app.vercel.app`).

---

## 3. Authorize Your Vercel Domain for Google Sign-In (Required)

If you skip either step below, Google Sign-In will fail with `auth/unauthorized-domain` or redirect back to the sign-in screen without a Google Sheets token.

### A. Firebase Authentication
1. Open the [Firebase Console](https://console.firebase.google.com/) and select project `gen-lang-client-0431215848`.
2. Go to **Authentication → Settings → Authorized domains**.
3. Click **Add domain** and add:
   - Your Vercel production domain (e.g. `your-app.vercel.app`, without `https://`)
   - Any custom domain you attach in Vercel

### B. Google Cloud OAuth Consent, Origins & Redirect URI
1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) for the same project.
2. Open your **OAuth 2.0 Client ID** (Web application).
3. Under **Authorized JavaScript origins**, add `https://your-app.vercel.app` (and your custom domain).
4. Only if you enabled `VITE_USE_SAME_ORIGIN_AUTH_PROXY=true` and set `VITE_FIREBASE_AUTH_DOMAIN`, add `https://your-app.vercel.app/__/auth/handler` under **Authorized redirect URIs** on the OAuth client linked in Firebase Console → Authentication → Sign-in method → Google → Web SDK configuration.
5. Confirm the **Google Sheets API** is enabled under **APIs & Services → Library**.
6. Share your Master Google Spreadsheet in Google Drive with every authorized employee's Google email (Editor for Sales Engineer/Sales Manager/Admin; Viewer for Viewer/Management).

---

## 4. Verify the Deployment

1. Open `https://your-app.vercel.app/api/health` — it should return JSON with `"status": "ok"`, `"runtime": "vercel"`, and `"spreadsheetConfigured": true`.
2. Open `https://your-app.vercel.app` and click **Sign in with Google**.
   - The app uses `signInWithPopup()` by default (best compatibility with Chrome/Safari storage partitioning and iframes).
   - If a browser disables `window.open` or blocks pop-ups outside an iframe, it automatically falls back to `signInWithRedirect()` + `getRedirectResult()`.
3. Confirm your Google Sheets tabs load on the Dashboard.

---

## 5. Notes on Vercel Serverless vs. Node.js Hosting

- **Live Sync**: Persistent WebSockets (`/ws`) are not supported on Vercel Serverless Functions. The client automatically detects this and stops reconnecting after 2 failed attempts while keeping **20-second background Google Sheets polling** active so edits stay synchronized.
- **Persistent Config & Custom Branding**: On Node.js / Cloud Run (`npm run build && npm start`), `.vti-config.json` persists both the connected spreadsheet ID and Admin Branding & Theme changes on disk. On Vercel serverless, the filesystem is read-only/ephemeral:
  - Set `GOOGLE_SPREADSHEET_ID` in Vercel Environment Variables so the app always stays connected to your Master Sheet.
  - To permanently change default logo or theme colors on Vercel deployments, update `DEFAULT_BRANDING` in `src/shared/branding.ts` and redeploy (or run the full-stack Node server on a persistent host).
- **Security**: OAuth access tokens are stored strictly in memory (never in `localStorage` or `sessionStorage`). Every `/api/*` request validates the Bearer token against Google and enforces role-based access from the `Users` Google Sheet tab.
