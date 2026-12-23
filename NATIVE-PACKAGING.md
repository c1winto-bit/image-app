# Native App Store & Google Play Packaging Guide (Capacitor)

**Image — Image Is Everything** ships first as an installable Progressive Web App (PWA) so users can install it straight to iOS and Android home screens with **$0 app store fees** and **0% App Store / Play revenue cut**.

If you decide later to also publish native binaries to the **Apple App Store ($99/year)** or **Google Play ($25 one-time)**, this repository is already structured for **Capacitor** with `capacitor.config.json`.

## Prerequisites
- Node.js 20+
- For iOS builds: macOS with Xcode 15+ and an Apple Developer Program account
- For Android builds: Android Studio + JDK 17 and a Google Play Console account

## Quick Start
```bash
# 1. Initialize package.json and install Capacitor
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android

# 2. Add native platforms (uses capacitor.config.json already in this repo)
npx cap add ios
npx cap add android

# 3. Copy web assets into the native shells (exclude .git and preview-shots before release)
npx cap sync

# 4. Open in Xcode or Android Studio to sign and submit
npx cap open ios
npx cap open android
```

## Store Compliance Notes
- **21+ Age Gate & Rating:** Set the app age rating to **17+ / Mature** (App Store) and **Mature 17+ / 18+** (Google Play) if Phase 2 includes whiskey, cigars, or nightlife lifestyle sections, and keep the 21+ gate active on launch.
- **In-App Purchases vs. Web Checkout:** If you sell unlocks or update subscriptions *inside* a native iOS/Android binary, Apple and Google generally require using StoreKit / Google Play Billing (15% small-business fee up to $1M/yr, 30% standard). Selling directly through the web PWA avoids that commission entirely.
- **Icons & Splash:** Use `icons/icon-512.png` and `icons/icon-maskable-512.png` with `@capacitor/assets` to auto-generate all native iOS and Android icon/splash sizes.
