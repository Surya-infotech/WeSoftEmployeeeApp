SavoryOps Crew: POS & Staff
========================

React Native employee app built with Expo. It connects to the SavoryOps backend for
staff workflows across roles such as waiter, host, cashier, chef, and head chef
(orders, kitchen, reservations, profile, and settings).


Requirements
------------
- Node.js (LTS recommended)
- npm
- Expo CLI is invoked via npm scripts (see package.json).
- Android Studio / Xcode (or Expo Go on a device) for running on emulators or hardware.


Getting started
---------------
1. Install dependencies:

   npm install

2. Point the app at your API server:

   Open app.json and set expo.extra.BACKEND_URL to your backend base URL, for example:
   http://YOUR_COMPUTER_LAN_IP:8081

   Use your machine's LAN IP when testing on a physical device; localhost on the phone
   refers to the phone itself, not your PC.

3. Optional — local env file:

   Copy .env.example to .env and edit BACKEND_URL. The project includes
   react-native-dotenv (@env); the running app currently reads BACKEND_URL from app.json's
   extra section, so either keep both aligned or refactor to load from env at build time.

4. Start the dev server:

   npm start

   Then press a for Android, i for iOS, or w for web, or scan the QR code with Expo Go.


Useful scripts
--------------
npm start   — Expo development server
npm run android — Start with Android target
npm run ios     — Start with iOS target
npm run web     — Run in web browser


Configuration files
-------------------
- app.json — App name, icons, ANDROID package (com.savoryops.employeeapp), expo.extra.BACKEND_URL
- eas.json — EAS Build profiles


License
-------
See package.json (MIT).
