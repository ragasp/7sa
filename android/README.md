# تطبيق أندرويد (APK)

مشروع WebView بسيط بيحمّل https://hessaty-class.pages.dev وبيسمح بالكاميرا والمايك.

البناء:
```
# يحتاج JDK 17 + Android SDK (platforms;android-34, build-tools;34.0.0)
export ANDROID_HOME=/path/to/sdk
export HESSATY_KEYSTORE=/path/to/release.keystore HESSATY_STORE_PASS=... HESSATY_KEY_ALIAS=... HESSATY_KEY_PASS=...
gradle assembleRelease     # الناتج: app/build/outputs/apk/release/app-release.apk
```
المفتاح (keystore) بيتحفظ خارج المستودع؛ من غيره مش هتقدر تحدّث التطبيق على نفس الجهاز بعدين.
