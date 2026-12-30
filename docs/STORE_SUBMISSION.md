# Store submission checklist

SHELF LIFE is a Capacitor app. The iOS and Android projects bundle the web client and call the hosted API at `VITE_API_BASE_URL`.

Bundle ID / application ID: `online.geminor.shelflife`  
Android target API: 36

The current source icon is `assets/images/icon.png` (1920×1920). Generated store and launcher assets live in `resources/`.

## What you must supply

You do not yet need these to keep CI green. You do need them to ship.

1. Apple Developer Program membership ($99/year).
2. Google Play Console developer account ($25 one-time).
3. App Store Connect API key: `.p8` contents, Key ID, Issuer ID, and Apple Team ID.
4. Android upload keystore, or permission to generate one.
5. Production API URL after the Vercel deploy.
6. Privacy policy URL. After deploy, `https://YOUR-DOMAIN/privacy` is available.
7. Support URL and contact email.
8. Store screenshots, description, category, age rating.
9. If the Play account is a new personal account: 12 testers for 14 days of closed testing.

## GitHub secrets and variables

Optional repository variable:

- `VITE_API_BASE_URL` — production HTTPS API origin used by native CI builds. If unset, CI uses `https://shelflife.example.invalid` so unsigned artifacts still compile.

Android signing secrets:

- `ANDROID_KEYSTORE_BASE64` — upload keystore, base64-encoded
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Play upload secret:

- `PLAY_SERVICE_ACCOUNT_JSON` — Play Console service-account JSON with permission to upload to the internal track

iOS signing / TestFlight secrets:

- `APP_STORE_CONNECT_API_KEY_P8` — contents of the `.p8` file
- `APP_STORE_CONNECT_KEY_ID`
- `APP_STORE_CONNECT_ISSUER_ID`
- `APPLE_TEAM_ID`

With no signing secrets, Actions still builds:

- Android artifact `shelflife-android`: `shelflife-debug.apk`, `shelflife-release.aab`, and an unsigned release APK when Gradle emits one
- iOS artifact `shelflife-ios`: `shelflife-ios-simulator.zip`

## Generate a local Android upload keystore

```bash
keytool -genkeypair -v -keystore shelflife-upload.keystore -alias shelflife -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 shelflife-upload.keystore > shelflife-upload.keystore.b64
```

Keep the keystore and passwords offline. Enable Play App Signing when you create the Play app.

## Point native builds at the hosted API

```bash
export VITE_API_BASE_URL=https://YOUR-VERCEL-APP.vercel.app
pnpm cap:sync
```

The API allows Capacitor origins `capacitor://localhost`, `https://localhost`, and `ionic://localhost`. Add any extra web origin to `CORS_ORIGINS`.

## App Store steps

1. Enroll in the Apple Developer Program.
2. In Certificates, Identifiers & Profiles, register App ID `online.geminor.shelflife`.
3. In App Store Connect, create the app record.
4. Add GitHub secrets listed above.
5. Re-run the iOS workflow, or archive locally in Xcode.
6. Upload the IPA to TestFlight (`workflow_dispatch` on the iOS workflow uploads when signing secrets exist).
7. Complete App Privacy:
   - Photos you upload are sent to your backend and, for cabinet scans, to the configured AI provider.
   - A random device ID is stored on device and used to keep shelves private.
   - No account login in v1.
8. Provide the privacy policy URL.
9. Upload screenshots:
   - 6.9" iPhone (1320 × 2868 or 1290 × 2796)
   - 6.5" iPhone if you still support that slot
   - iPad if you keep iPad support enabled
10. Use `resources/app-store-1024.png` for the App Store icon. It is 1024×1024 with no alpha.
11. Answer export compliance: the app uses standard HTTPS only.
12. Submit for review. Mention camera use for cabinet scanning.

Camera permission strings already in `ios/App/App/Info.plist`:

- `NSCameraUsageDescription`
- `NSPhotoLibraryUsageDescription`
- `NSPhotoLibraryAddUsageDescription`

## Google Play steps

1. Create a Play Console developer account.
2. Create the app with package name `online.geminor.shelflife`.
3. Upload `resources/play-store-512.png` as the high-res icon.
4. Complete the Data safety form: photos, device ID, and AI processing of cabinet images.
5. Add the privacy policy URL.
6. Provide phone screenshots (at least 2).
7. Upload a signed AAB from the Android workflow after keystore secrets are set.
8. Start an internal or closed test.

### New personal Play accounts

If the Play account is a newly created personal account, Google requires a closed test with **at least 12 testers opted in for 14 continuous days** before production access. Organization accounts are exempt. Collect 12 tester emails before you start that clock.

Target API 36 is already set in `android/variables.gradle`.

## Suggested listing copy

**Name:** SHELF LIFE  
**Short description:** Scan your cabinet, import recipes, and cook from what you already have.  
**Category:** Food & Drink  
**Camera use:** Scan pantry and fridge shelves to detect ingredients and suggest recipes.

## After the stores are live

Update geminor.online app buttons with the real App Store and Play URLs. Keep `/privacy` reachable without login.
