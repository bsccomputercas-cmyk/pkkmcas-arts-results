# PKKMCAS Arts Results Android app

This Android app is a lightweight WebView wrapper for the live website:
https://pkkmcas-arts-results.bsccomputercas.workers.dev/

It loads the website directly, so published website changes and D1-backed results are reflected in the app without rebuilding the APK. Internet access is required.

## Install on iPhone and iPad

The live website is also configured as an installable Home Screen web app (PWA). On an iPhone or iPad:

1. Open the live website in **Safari**.
2. Tap **Share**.
3. Choose **Add to Home Screen**.
4. Tap **Add**.

Open the new Home Screen icon to use the app-like full-screen experience. Website and database updates appear automatically because this uses the live website.

An iOS APK is not installable on iPhone. A native iOS IPA/App Store release requires an Apple developer signing setup and an Apple build environment; this repository currently provides the cross-platform PWA route for iOS.

## Build an APK

The GitHub Actions workflow at `.github/workflows/build-android-apk.yml` builds a debug-installable APK automatically when Android files change, or when manually started from the Actions tab.

After the workflow succeeds:
1. Open the repository's **Actions** tab.
2. Select **Build Android APK** and the latest successful run.
3. Under **Artifacts**, download **PKKMCAS-Arts-Results-APK**.
4. Extract the ZIP and install `app-debug.apk` on an Android phone. If Android asks, allow installation from that source.

The APK is debug-signed for direct testing and sharing. A Play Store release should use a separately managed release signing key.
