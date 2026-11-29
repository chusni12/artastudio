#!/usr/bin/env bash
set -e

# Resolve repository root directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${ROOT_DIR}"

echo "=========================================="
echo "  ArtaStudio Windows Packaging Script"
echo "=========================================="

# 1. Pre-build web client
echo "[1/2] Pre-building web client..."
if command -v npm >/dev/null 2>&1; then
  npm run build
else
  echo "Error: npm command not found. Please install Node.js and npm." >&2
  exit 1
fi

# 2. Package for Windows
echo "[2/2] Packaging with electron-builder for Windows (NSIS & Portable)..."
if [ -x "./node_modules/.bin/electron-builder" ]; then
  ./node_modules/.bin/electron-builder --win nsis portable --config desktop/electron-builder.json "$@"
else
  npx electron-builder --win nsis portable --config desktop/electron-builder.json "$@"
fi

echo "Windows packaging process completed successfully."
