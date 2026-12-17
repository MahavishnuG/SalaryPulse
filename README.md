# SalaryPulse – Android app

Personal salary & budget manager for India. React + Vite web app, packaged as a native
Android app with Capacitor. All data stays on the phone.

## Design

ColorOS-inspired, light-first UI with a true-dark mode:
- Borderless white cards on a soft grey canvas, 24px corners, pill buttons, segmented tabs, toggle switches
- One brand green (`#00A266`) for actions; budget colours are fixed everywhere (Savings = blue, Bills = orange, Daily = aqua) and come from a colour-blind-safe palette
- Inter font bundled locally (works offline); design tokens live in `src/index.css`, chart colours in `src/theme/chartTheme.ts`

**Home dashboard**: balance hero card, quick actions, today's-limit gauge, smart alerts, budget rings,
cumulative spending vs. even-pace chart, top categories, upcoming bills, savings goals, recent transactions.
**Reports**: salary vs. spending (stacked), category breakdown, savings trend.

Android extras: own adaptive launcher icon (with Android 13 themed icon), splash screen, status-bar icons that
follow the theme, hardware back button (close sheet → previous screen → press twice to exit), undo for deletes.

## What runs natively on Android

| Feature | How it works |
|---|---|
| **Automatic bank SMS reading** | `SmsTrackerPlugin` (Java) reads the SMS inbox and listens for new SMS. Only messages from business sender IDs (e.g. `VM-HDFCBK`, `AD-SBIUPI`) that contain an amount and a transaction word are passed to the app. Personal numbers and OTP/PIN messages are dropped on the native side. |
| **Catch-up on open** | Every time the app opens or comes back to the foreground it reads bank SMS received since the last sync (first time: from the start of the current salary cycle). Already-processed SMS are skipped. |
| **Alert when the app is closed** | `SmsReceiver` posts a "₹X spent · Tap to review" notification as soon as a bank SMS arrives. |
| **Real notifications** | `@capacitor/local-notifications`: budget/daily-limit/salary/savings alerts appear in the status bar. Tapping one opens the right screen. |
| **Bill reminders** | Scheduled as real alarms (9 AM, N days before the due date), so they fire even when the app is closed. |

Debits go to the **Waiting for approval** list unless you switch on *Auto-add debits without approval*.

## Build the APK (Windows / Mac)

Requirements: Node.js 20+, Android Studio (with Android SDK 36), JDK 21 (bundled with Android Studio).

```bash
cd APP
npm ci                 # installs exact versions from package-lock.json
npm test               # unit tests (finance, SMS parser, navigation, bill reminders)
npm run android:build  # vite build + cap sync android
npx cap open android   # opens Android Studio
```

In Android Studio: wait for Gradle sync, then **Build → Build App Bundle(s) / APK(s) → Build APK(s)**,
or press ▶ with your phone connected (USB debugging on).

## Test on a real phone

1. Install and open the app. Set your salary in **Edit Salary & Plan**.
2. **Transactions → SMS Tracker → Allow SMS access**. Allow SMS, then allow notifications.
   - If Android says **"Restricted setting"** (common for apps installed outside the Play Store):
     open *Settings → Apps → SalaryPulse → ⋮ menu → Allow restricted settings*, then try again.
3. Bank SMS from the current salary cycle are imported; debits appear under *Waiting for approval*.
4. Close the app and make a small UPI payment: you should get a "₹… spent" notification.
5. Settings → **Enable Device Push** turns on budget alerts and bill reminders.

Note: if the app is **force-stopped** (Settings → Force stop), Android blocks the live SMS
receiver until the app is opened again; missed SMS are still picked up from the inbox on next open.

## Publishing on Google Play

READ_SMS / RECEIVE_SMS are restricted permissions. Play allows them for
**"SMS-based money management – apps that track and manage budget"**, but only after approval:

1. Play Console → App content → **Sensitive permissions → SMS and Call Log**: choose the
   *SMS-based money management* exception and describe the feature.
2. Upload a short **video** showing the in-app disclosure (the "Read bank SMS automatically" card)
   followed by the permission dialog and the feature working.
3. Add a **privacy policy** URL stating that SMS are processed only on the device and never uploaded.
4. Fill in the **Data safety** form (SMS: collected? No — processed on device only).
5. Build a signed **App Bundle (.aab)**: Build → Generate Signed Bundle / APK. Increase
   `versionCode` in `android/app/build.gradle` for every upload.

## Project layout

```
src/                         React app
src/native/smsTracker.ts     JS bridge to the native SMS plugin + sync bookkeeping
src/utils/notifications.ts   Native + browser notifications, bill reminder scheduling
src/utils/billReminders.ts   Reminder date logic (tested)
src/utils/smsParser.ts       Bank SMS parser (amount, bank, merchant, category)
android/app/src/main/java/com/salarypulse/app/sms/
  SmsTrackerPlugin.java      permissions, inbox reading, live events
  SmsReceiver.java           incoming SMS broadcast receiver
  BankSmsFilter.java         on-device filter: bank senders only, no OTPs
  SmsNotifier.java           background "transaction detected" notification
```
