# PKKMCAS Arts Results Android app

This Android app is a lightweight WebView wrapper for the live website:
https://pkkmcas-arts-results.bsccomputercas.workers.dev/

It loads the website directly, so published website changes and D1-backed results are reflected in the app without rebuilding the APK. Internet access is required.

## Build an APK

The GitHub Actions workflow at `.github/workflows/build-android-apk.yml` builds a debug-installable APK automatically when Android files change, or when manually started from the Actions tab.

After the workflow succeeds:
1. Open the repository's **Actions** tab.
2. Select **Build Android APK** and the latest successful run.
3. Under **Artifacts**, download **PKKMCAS-Arts-Results-APK**.
4. Extract the ZIP and install `app-debug.apk` on an Android phone. If Android asks, allow installation from that source.

The APK is debug-signed for direct testing and sharing. A Play Store release should use a separately managed release signing key.
