# Mushaf Badran 1.4.3 (Android) - source backup

Built from the published 1.4.2 APK (the earlier source snapshot did not have the 1.4.1/1.4.2 native changes).

- `apktool-project/`  full apktool project of 1.4.3 (smali, res, manifest). Rebuild: `apktool b apktool-project --use-aapt2`, then zipalign and apksigner with the existing key (cert SHA-256 d4614600...). The signing password is NOT in this repo; it is in the owner's vault entry "Android signing key (badran-ring.jks)".
- `java-src/AudioKeepService.java`  the new native audio service (source of truth for 1.4.3). It was compiled with javac + d8 and converted with baksmali into `apktool-project/smali/com/badran/mushaf/AudioKeepService*.smali`.
- `java-src/MainActivity.java` etc.  decompiled from 1.4.2 for reading only (not used to build).
- versionCode 14, versionName 1.4.3.
