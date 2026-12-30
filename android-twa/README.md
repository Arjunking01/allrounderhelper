# Android WhatsApp PDF Open & TWA Build Guide

ALLROUNDER HELPER supports two ways to open WhatsApp PDFs on Android:

## Option 1 — Instant PWA Share (No APK needed, works today on Android Chrome)
The web app already ships with **Web Share Target Level 2** (`share_target` in `manifest.webmanifest` + `POST /share-pdf` handler in `public/sw-notifications.js`):
1. Deploy to Vercel and install ALLROUNDER HELPER from Chrome (**Install app**).
2. In **WhatsApp**, long-press or open any PDF → tap **Share** → select **ALLROUNDER HELPER**.
3. The Service Worker captures the PDF and opens it straight into the zero-chrome fullscreen PDF Reader.

## Option 2 — Android TWA APK (Single-tap "Open with ALLROUNDER HELPER" next to Adobe Acrobat)
If you also want ALLROUNDER HELPER to appear in Android's native **Open with** menu when tapping a PDF once:
1. Install Bubblewrap CLI (Node 20+ + JDK 17 + Android SDK):
   ```bash
   npm i -g @bubblewrap/cli
   ```
2. Inside this `android-twa/` folder, generate the Android project from `twa-manifest.json`:
   ```bash
   bubblewrap update
   ```
3. Paste the `<intent-filter>` from `AndroidManifest-pdf-intent.xml` inside `LauncherActivity` in `app/src/main/AndroidManifest.xml`, then build the signed APK:
   ```bash
   bubblewrap build
   ```
4. Copy the generated SHA-256 fingerprint into `public/.well-known/assetlinks.json` and redeploy Vercel so the TWA opens fullscreen without Chrome's URL bar.
