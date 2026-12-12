# Money Manager (personal Android app)

Offline expense tracker: PKR/USD, 50/30/20 salary limits, bank SMS auto-logging,
quick-add shortcut, lent & borrowed, monthly insights. All data stays on the phone.

## Build the APK (no Android Studio needed)
1. Install Node 20+. In this folder: `npm install`
2. `npm install -g eas-cli` then `eas login` (free Expo account)
3. `eas build -p android --profile preview`  -> download the .apk from the link and install it
   (allow "install unknown apps" on the phone).

Or build locally with Android Studio: `npx expo run:android --variant release`.

Note: SMS reading needs a real build; it does not work inside Expo Go.

## Using it
- First launch asks for SMS permission and scans the last 30 days of bank messages.
  Matches show on Home under "From your bank SMS": tap the tick to add, the cross to skip.
- Long-press the app icon, then "Add expense" for quick-add.
- Settings: choose PKR or USD, set your salary (limits update), rescan SMS, export a backup.
- Long-press an entry on Home to delete it.
- SMS are scanned when the app opens or when you tap "Scan bank SMS now" (not in the background).
- src/parse.ts holds the SMS rules; add your bank's wording or merchants there.
