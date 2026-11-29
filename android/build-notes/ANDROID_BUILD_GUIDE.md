# Android (.apk with PRoot Debian) Build Guide
1. Requirements:
   - JDK 17+ (javac, java)
   - Android SDK API 34+ ($ANDROID_HOME)
   - Gradle 8+ or ./gradlew wrapper
2. Web Assets Sync:
   npm run build
   npx cap sync android
3. PRoot Debian Runtime:
   - android/setup-proot.sh boots Debian in user space with ptrace syscall emulation.
   - scripts/init-embedded-debian.sh provisions Node.js, git, and native build tools.
4. APK Compilation:
   cd android && ./gradlew assembleDebug (or assembleRelease)
5. Output Location:
   android/app/build/outputs/apk/debug/app-debug.apk
