#!/usr/bin/env bash
# ==============================================================================
# ArtaStudio - Automated Linux AppImage Packaging Script
# ==============================================================================
# Workflows performed by this script:
# 1. Validates build environment prerequisites (Node.js, npm, electron-builder or appimagetool).
# 2. Compiles frontend UI bundle via 'npm run build'.
# 3. Packages application into a single portable .AppImage file under 'dist-desktop/'.
# 4. Handles automatic fallback and instructions when electron-builder is invoked via npx.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DESKTOP_DIR="$PROJECT_ROOT/desktop"
DIST_DESKTOP_DIR="$PROJECT_ROOT/dist-desktop"
CLIENT_DIST_DIR="$PROJECT_ROOT/client/dist"
DESKTOP_ENTRY_FILE="$DESKTOP_DIR/artastudio.desktop"

echo "=========================================================="
echo " Starting ArtaStudio Linux AppImage Packaging"
echo " Working Directory: $PROJECT_ROOT"
echo " Output Directory : $DIST_DESKTOP_DIR"
echo "=========================================================="

cd "$PROJECT_ROOT"

# Ensure output directory exists
mkdir -p "$DIST_DESKTOP_DIR"

# ------------------------------------------------------------------------------
# Step 1: Check prerequisites (Node.js, npm, electron-builder or appimagetool)
# ------------------------------------------------------------------------------
echo ""
echo "[1/4] Checking build prerequisites..."

# 1. Verify Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "[-] Error: Node.js runtime is not installed or not in PATH." >&2
  echo "    Please install Node.js (v18.0.0 or higher): https://nodejs.org/" >&2
  exit 1
fi
NODE_VERSION="$(node -v)"
echo "  [✓] Node.js detected: $NODE_VERSION"

# 2. Verify npm
if ! command -v npm >/dev/null 2>&1; then
  echo "[-] Error: npm is not installed or not in PATH." >&2
  echo "    Please install npm: https://docs.npmjs.com/downloading-and-installing-node-js-and-npm" >&2
  exit 1
fi
NPM_VERSION="$(npm -v)"
echo "  [✓] npm detected: $NPM_VERSION"

# 3. Detect packaging tool (electron-builder or appimagetool)
BUILD_TOOL=""
ELECTRON_BUILDER_CMD=""
APPIMAGETOOL_CMD=""

if command -v electron-builder >/dev/null 2>&1; then
  BUILD_TOOL="electron-builder"
  ELECTRON_BUILDER_CMD="electron-builder"
  echo "  [✓] electron-builder detected in PATH: $(command -v electron-builder)"
elif [ -x "$PROJECT_ROOT/node_modules/.bin/electron-builder" ]; then
  BUILD_TOOL="electron-builder"
  ELECTRON_BUILDER_CMD="$PROJECT_ROOT/node_modules/.bin/electron-builder"
  echo "  [✓] electron-builder detected in project node_modules: $ELECTRON_BUILDER_CMD"
elif [ -x "$DESKTOP_DIR/node_modules/.bin/electron-builder" ]; then
  BUILD_TOOL="electron-builder"
  ELECTRON_BUILDER_CMD="$DESKTOP_DIR/node_modules/.bin/electron-builder"
  echo "  [✓] electron-builder detected in desktop node_modules: $ELECTRON_BUILDER_CMD"
elif command -v appimagetool >/dev/null 2>&1; then
  BUILD_TOOL="appimagetool"
  APPIMAGETOOL_CMD="appimagetool"
  echo "  [✓] appimagetool detected in PATH: $(command -v appimagetool)"
elif [ -x "$PROJECT_ROOT/tools/appimagetool" ]; then
  BUILD_TOOL="appimagetool"
  APPIMAGETOOL_CMD="$PROJECT_ROOT/tools/appimagetool"
  echo "  [✓] appimagetool detected in tools/: $APPIMAGETOOL_CMD"
elif command -v npx >/dev/null 2>&1; then
  BUILD_TOOL="npx-electron-builder"
  ELECTRON_BUILDER_CMD="npx --yes electron-builder"
  echo "  [!] Neither electron-builder nor appimagetool found installed locally or in PATH."
  echo "  [i] Fallback: Invoking electron-builder via npx ('$ELECTRON_BUILDER_CMD')."
  echo "  [i] Instruction: To speed up future packaging and avoid network delays,"
  echo "      install electron-builder in devDependencies or globally:"
  echo "        npm install --save-dev electron-builder electron"
  echo "      or install appimagetool from:"
  echo "        https://github.com/AppImage/appimagetool/releases"
else
  echo "[-] Error: Neither electron-builder nor appimagetool was found, and npx is unavailable." >&2
  echo "    Please install electron-builder: npm install -g electron-builder" >&2
  echo "    Or install appimagetool: https://github.com/AppImage/appimagetool/releases" >&2
  exit 1
fi

# ------------------------------------------------------------------------------
# Step 2: Build frontend UI assets (npm run build)
# ------------------------------------------------------------------------------
echo ""
echo "[2/4] Building frontend UI assets via 'npm run build'..."
npm run build

if [ ! -d "$CLIENT_DIST_DIR" ] || [ ! -f "$CLIENT_DIST_DIR/index.html" ]; then
  echo "[-] Error: Frontend build verification failed: $CLIENT_DIST_DIR/index.html was not generated." >&2
  exit 1
fi
echo "  [✓] Frontend UI assets verified in: $CLIENT_DIST_DIR"

# ------------------------------------------------------------------------------
# Step 3: Verify XDG desktop entry file
# ------------------------------------------------------------------------------
echo ""
echo "[3/4] Verifying desktop entry specification..."
if [ ! -f "$DESKTOP_ENTRY_FILE" ]; then
  echo "[-] Error: Desktop entry file not found at: $DESKTOP_ENTRY_FILE" >&2
  exit 1
fi
echo "  [✓] Desktop entry file verified: $DESKTOP_ENTRY_FILE"

# ------------------------------------------------------------------------------
# Step 4: Package into a single portable .AppImage file under dist-desktop/
# ------------------------------------------------------------------------------
echo ""
echo "[4/4] Packaging portable AppImage into $DIST_DESKTOP_DIR..."

if [ "$BUILD_TOOL" = "electron-builder" ] || [ "$BUILD_TOOL" = "npx-electron-builder" ]; then
  if [ "$BUILD_TOOL" = "npx-electron-builder" ]; then
    echo "  [i] Executing electron-builder fallback via npx..."
  fi

  # Prepare temporary build resources if needed
  BUILD_RESOURCES_DIR="$DESKTOP_DIR/build"
  mkdir -p "$BUILD_RESOURCES_DIR"
  cp -f "$DESKTOP_ENTRY_FILE" "$BUILD_RESOURCES_DIR/artastudio.desktop" 2>/dev/null || true

  # Run electron-builder targeting linux AppImage
  $ELECTRON_BUILDER_CMD \
    --project "$DESKTOP_DIR" \
    --linux AppImage \
    -c.electronVersion="33.2.0" \
    -c.directories.output="../dist-desktop"

  # Clean up temporary build artifacts (leave only .AppImage in dist-desktop)
  rm -rf "$DIST_DESKTOP_DIR/linux-unpacked" "$DIST_DESKTOP_DIR/builder-debug.yml" "$BUILD_RESOURCES_DIR" 2>/dev/null || true

elif [ "$BUILD_TOOL" = "appimagetool" ]; then
  echo "  [i] Packaging using appimagetool..."

  APPDIR="$(mktemp -d -t artastudio-appdir-XXXXXX)"
  trap 'rm -rf "$APPDIR"' EXIT

  # Structure AppDir hierarchy
  mkdir -p "$APPDIR/usr/bin" "$APPDIR/usr/share/artastudio" "$APPDIR/usr/share/applications" "$APPDIR/usr/share/icons/hicolor/scalable/apps"

  # Desktop integration files
  cp "$DESKTOP_ENTRY_FILE" "$APPDIR/artastudio.desktop"
  cp "$DESKTOP_ENTRY_FILE" "$APPDIR/usr/share/applications/artastudio.desktop"

  # Create SVG icon if none present
  if [ ! -f "$APPDIR/artastudio.svg" ]; then
    cat <<'SVG_EOF' > "$APPDIR/artastudio.svg"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <rect width="128" height="128" rx="24" fill="#0f172a"/>
  <path d="M32 96 L64 32 L96 96 Z" fill="none" stroke="#f59e0b" stroke-width="8" stroke-linejoin="round"/>
  <circle cx="64" cy="72" r="10" fill="#38bdf8"/>
</svg>
SVG_EOF
    cp "$APPDIR/artastudio.svg" "$APPDIR/.DirIcon"
    cp "$APPDIR/artastudio.svg" "$APPDIR/usr/share/icons/hicolor/scalable/apps/artastudio.svg"
  fi

  # Deploy project payload to AppDir
  cp -r "$PROJECT_ROOT/package.json" "$APPDIR/usr/share/artastudio/"
  cp -r "$PROJECT_ROOT/bin" "$APPDIR/usr/share/artastudio/"
  cp -r "$PROJECT_ROOT/server" "$APPDIR/usr/share/artastudio/"
  cp -r "$PROJECT_ROOT/shared" "$APPDIR/usr/share/artastudio/"
  mkdir -p "$APPDIR/usr/share/artastudio/client"
  cp -r "$CLIENT_DIST_DIR" "$APPDIR/usr/share/artastudio/client/dist"
  if [ -d "$PROJECT_ROOT/node_modules" ]; then
    cp -r "$PROJECT_ROOT/node_modules" "$APPDIR/usr/share/artastudio/"
  fi

  # AppRun entry point script
  cat <<'APPRUN_EOF' > "$APPDIR/AppRun"
#!/bin/sh
HERE="$(dirname "$(readlink -f "${0}")")"
export ARTASTUDIO_APPIMAGE=1
export ARTASTUDIO_DIR="$HERE/usr/share/artastudio"
export PATH="$HERE/usr/bin:$PATH"

if [ -x "$HERE/usr/bin/node" ]; then
  NODE_CMD="$HERE/usr/bin/node"
elif command -v node >/dev/null 2>&1; then
  NODE_CMD="$(command -v node)"
else
  echo "[-] Error: Node.js runtime not found on host system." >&2
  exit 1
fi

exec "$NODE_CMD" "$HERE/usr/share/artastudio/bin/artastudio.js" "$@"
APPRUN_EOF
  chmod +x "$APPDIR/AppRun"

  # usr/bin launcher wrapper
  cat <<'LAUNCHER_EOF' > "$APPDIR/usr/bin/artastudio"
#!/bin/sh
HERE="$(dirname "$(dirname "$(readlink -f "${0}")")")"
exec "$HERE/AppRun" "$@"
LAUNCHER_EOF
  chmod +x "$APPDIR/usr/bin/artastudio"

  # Run appimagetool to create the final single AppImage artifact
  ARCH="$(uname -m)"
  TARGET_APPIMAGE="$DIST_DESKTOP_DIR/ArtaStudio-1.0.0-${ARCH}.AppImage"
  ARCH="$ARCH" $APPIMAGETOOL_CMD "$APPDIR" "$TARGET_APPIMAGE"
fi

# ------------------------------------------------------------------------------
# Verification of generated .AppImage artifact
# ------------------------------------------------------------------------------
APPIMAGE_ARTIFACT="$(find "$DIST_DESKTOP_DIR" -maxdepth 1 -name "*.AppImage" -type f | head -n 1 || true)"

if [ -n "$APPIMAGE_ARTIFACT" ] && [ -f "$APPIMAGE_ARTIFACT" ]; then
  ARTIFACT_SIZE="$(du -h "$APPIMAGE_ARTIFACT" | cut -f1)"
  chmod +x "$APPIMAGE_ARTIFACT"
  echo ""
  echo "=========================================================="
  echo "  ✅ AppImage Packaging Succeeded!"
  echo "  Artifact : $APPIMAGE_ARTIFACT"
  echo "  Size     : $ARTIFACT_SIZE"
  echo "=========================================================="
else
  echo ""
  echo "[-] Error: Packaging completed but no .AppImage artifact was found in $DIST_DESKTOP_DIR." >&2
  exit 1
fi
