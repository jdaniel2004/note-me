# NoteMe app — dev build, thermal printing & push

The app runs in **Expo Go** for everyday development, but **thermal printing** and
**real push notifications** need native modules, so they only work in a
**development build** (not Expo Go).

## 1. Create a dev build (EAS)

```bash
npm i -g eas-cli           # once
cd apps/app
eas login
eas init                   # creates the EAS project + writes extra.eas.projectId to app.json
eas build --profile development --platform android   # or: ios
```

Install the resulting APK/build on the device, then run the JS:

```bash
npm run start --workspace @noteme/app   # press 's' if needed; open in the dev build, not Expo Go
```

Profiles live in [eas.json](eas.json): `development` (dev client), `preview`
(internal APK), `production`.

## 2. Push notifications (FCM / APNs)

`expo-notifications` is wired: on a dev build the app requests permission, gets
an **Expo push token** (needs `extra.eas.projectId`, set by `eas init`) and
registers it with the backend (`POST /push/register`). When the kitchen marks a
table ready, the backend sends an Expo push to every registered device of the
restaurant (plus the realtime in-app banner).

To actually deliver pushes you must configure credentials once:

- **Android**: `eas credentials` → set up an FCM v1 service account key.
- **iOS**: `eas credentials` → APNs key.

In Expo Go / web there's no remote token, so it falls back to the in-app alert.

## 3. Thermal printing (ESC/POS, network)

In the app: open a receipt → **Configurar impressora** → enable *Impressora de
rede*, set the printer **IP** (and port, usually `9100`), save, and use **Teste
de impressão**. Receipts then print via **Imprimir térmica**.

This uses `react-native-tcp-socket` to send raw ESC/POS bytes (init → CP1252
text → cut) to the printer over the LAN — so it needs the dev build. The
**Imprimir / PDF** and **Partilhar PDF** buttons still work everywhere (incl.
Expo Go) via `expo-print`.

Bluetooth printers need an additional native library (not yet added).
