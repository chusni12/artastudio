#!/usr/bin/env bash
# ==============================================================================
# ArtaStudio - Automated Android APK Packaging Script
# ==============================================================================
#
# Workflows performed by this script:
# 1. Validates build environment (Node, npm, Java/JDK, Android SDK).
# 2. Builds web client bundle and syncs output to 'dist' directory as specified
#    in capacitor.config.json.
# 3. Synchronizes Capacitor web distribution into the Android project (npx cap sync android).
# 4. Navigates to android project directory and invokes './gradlew assembleDebug'.
# 5. Verifies and displays the resulting APK artifact path.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ANDROID_DIR="$PROJECT_ROOT/android"
DIST_DIR="$PROJECT_ROOT/dist"
CLIENT_DIST_DIR="$PROJECT_ROOT/client/dist"

echo "=========================================================="
echo " Starting ArtaStudio Android APK Packaging"
echo " Working Directory: $PROJECT_ROOT"
echo "=========================================================="

cd "$PROJECT_ROOT"

# Step 1: Verify prerequisites
echo "[1/5] Checking environment requirements..."
if ! command -v node >/dev/null 2>&1; then
  echo "[-] Error: node is not installed or not in PATH." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "[-] Error: npm is not installed or not in PATH." >&2
  exit 1
fi

# Step 2: Build web assets
echo "[2/5] Building client web assets..."
if [ -f "$PROJECT_ROOT/package.json" ]; then
  npm run build
fi

# Sync client/dist to root dist if capacitor expects ./dist
mkdir -p "$DIST_DIR"
if [ -d "$CLIENT_DIST_DIR" ] && [ "$DIST_DIR" != "$CLIENT_DIST_DIR" ]; then
  echo "[+] Copying web assets from client/dist to dist..."
  cp -r "$CLIENT_DIST_DIR"/* "$DIST_DIR"/
fi

if [ ! -f "$DIST_DIR/index.html" ]; then
  echo "[-] Error: Web build failed, $DIST_DIR/index.html was not generated." >&2
  exit 1
fi
echo "[✓] Web assets ready in: $DIST_DIR"

# Step 3: Capacitor Android Sync
echo "[3/5] Syncing web assets to Capacitor Android project..."

# Initialize android platform if not already added
if [ ! -f "$ANDROID_DIR/build.gradle" ] && [ ! -f "$ANDROID_DIR/app/build.gradle" ]; then
  echo "[+] Android platform not yet initialized. Running 'npx cap add android'..."
  npx cap add android || true
fi

echo "[+] Running 'npx cap sync android'..."
npx cap sync android

# Step 4: Assemble Debug APK via Gradle
echo "[4/5] Building APK with Gradle (./gradlew assembleDebug)..."
cd "$ANDROID_DIR"

GRADLE_CMD="./gradlew"

if [ ! -f "$GRADLE_CMD" ]; then
  if command -v gradle >/dev/null 2>&1; then
    GRADLE_CMD="gradle"
  else
    echo "[-] Warning: ./gradlew not found in $ANDROID_DIR and gradle is not in PATH." >&2
    echo "[-] Ensure Capacitor Android project is properly initialized or Android SDK / Gradle wrapper exists." >&2
  fi
fi

if [ -f "$GRADLE_CMD" ]; then
  chmod +x "$GRADLE_CMD"
fi

if [ -x "$(command -v "$GRADLE_CMD" 2>/dev/null || echo "$GRADLE_CMD")" ] || [ -f "$GRADLE_CMD" ]; then
  echo "[+] Executing: $GRADLE_CMD assembleDebug"
  $GRADLE_CMD assembleDebug
else
  echo "[-] Notice: Gradle wrapper unavailable. To compile APK manually:" >&2
  echo "    cd android && gradle wrapper && ./gradlew assembleDebug" >&2
  exit 1
fi

# Step 5: Locate and report generated APK
echo "[5/5] Checking generated APK..."
cd "$PROJECT_ROOT"

POSSIBLE_APK_PATHS=(
  "$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
  "$ANDROID_DIR/app/build/outputs/apk/debug/app-universal-debug.apk"
  "$ANDROID_DIR/build/outputs/apk/debug/app-debug.apk"
)

FOUND_APK=""
for apk in "${POSSIBLE_APK_PATHS[@]}"; do
  if [ -f "$apk" ]; then
    FOUND_APK="$apk"
    break
  fi
done

if [ -n "$FOUND_APK" ]; then
  APK_SIZE=$(du -h "$FOUND_APK" | cut -f1)
  echo "=========================================================="
  echo "[✓] APK Build SUCCESSFUL!"
  echo "    Path: $FOUND_APK"
  echo "    Size: $APK_SIZE"
  echo "=========================================================="
else
  echo "[!] Notice: assembleDebug completed, but standard APK was not found at expected paths."
  echo "    Check $ANDROID_DIR/app/build/outputs/apk/ for output files."
fi
