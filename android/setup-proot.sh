#!/usr/bin/env bash
# ==============================================================================
# ArtaStudio - Android PRoot Architecture & Debian Bootstrap Script
# ==============================================================================
#
# ARCHITECTURE OVERVIEW:
# ---------------------
# Running a full-featured Node.js backend with terminal execution (node-pty/pty.js,
# git, compiler toolchains) on Android is constrained by Android's SELinux policies,
# no-exec /data mount flags, and the lack of root privileges (no standard chroot).
#
# PRoot solves this by using user-space system call tracing (via ptrace):
# 1. Syscall Interception: Intercepts path translation and permission syscalls.
# 2. Fake Root (-0): Simulates root UID/GID 0 so standard Linux software (apt, node)
#    operates without permission denied errors.
# 3. Mount Emulation (-b): Binds Android system pseudo-filesystems (/dev, /proc, /sys)
#    and the app's workspace directory into the guest rootfs.
# 4. Binary Compatibility: Executes standard glibc-based ARM64/x86_64 Debian binaries
#    without requiring native Android Bionic libc porting.
#
# EXECUTION ENVIRONMENTS:
# ----------------------
# 1. Capacitor Android App:
#    - Native shell executes this script inside app internal storage:
#      $FILES_DIR (/data/data/com.artastudio.app/files)
# 2. Termux Environment:
#    - Executed directly or via Termux:Tasker / Termux PRoot-Distro integration.
#
# ==============================================================================

set -euo pipefail

# Configuration & Directories
APP_ID="com.artastudio.app"
DEFAULT_FILES_DIR="/data/data/${APP_ID}/files"

# Auto-detect base directory (Capacitor files dir vs Termux vs Custom)
if [ -n "${FILES_DIR:-}" ]; then
  BASE_DIR="$FILES_DIR"
elif [ -d "/data/data/${APP_ID}/files" ]; then
  BASE_DIR="/data/data/${APP_ID}/files"
elif [ -n "${PREFIX:-}" ] && [ -d "${HOME:-}" ]; then
  BASE_DIR="${HOME}/.artastudio-proot"
else
  BASE_DIR="${HOME:-/tmp}/artastudio-proot"
fi

FILES_DIR="$BASE_DIR"
ROOTFS_DIR="${FILES_DIR}/debian"
BIN_DIR="${FILES_DIR}/bin"
RUN_DIR="${FILES_DIR}/run"
LOG_DIR="${FILES_DIR}/logs"
PID_FILE="${RUN_DIR}/artastudio-server.pid"
LOG_FILE="${LOG_DIR}/server.log"
SERVER_PORT="${PORT:-4000}"

# Debian Rootfs Mirror & Architecture mapping
detect_arch() {
  local machine
  machine="$(uname -m)"
  case "$machine" in
    aarch64|arm64)
      echo "arm64"
      ;;
    armv7l|armhf)
      echo "armhf"
      ;;
    x86_64|amd64)
      echo "amd64"
      ;;
    i686|x86)
      echo "i386"
      ;;
    *)
      echo "arm64" # Default fallback for modern Android devices
      ;;
  esac
}

ARCH="$(detect_arch)"
DEBIAN_ROOTFS_URL="https://github.com/termux/proot-distro/releases/download/v4.20.0/debian-${ARCH}-pd-v4.20.0.tar.xz"

# Locate proot executable
find_proot() {
  if command -v proot >/dev/null 2>&1; then
    command -v proot
  elif [ -x "${BIN_DIR}/proot" ]; then
    echo "${BIN_DIR}/proot"
  elif [ -x "/data/data/com.termux/files/usr/bin/proot" ]; then
    echo "/data/data/com.termux/files/usr/bin/proot"
  else
    echo ""
  fi
}

init_directories() {
  echo "[+] Initializing PRoot directory structure..."
  mkdir -p "$FILES_DIR"
  mkdir -p "$ROOTFS_DIR"
  mkdir -p "$BIN_DIR"
  mkdir -p "$RUN_DIR"
  mkdir -p "$LOG_DIR"
}

bootstrap_rootfs() {
  echo "[+] Setting up Debian rootfs in: $ROOTFS_DIR"
  init_directories

  if [ -f "${ROOTFS_DIR}/bin/sh" ] && [ -f "${ROOTFS_DIR}/etc/os-release" ]; then
    echo "[✓] Debian rootfs already bootstrapped."
    return 0
  fi

  echo "[+] Rootfs not found. Bootstrapping Debian (${ARCH})..."

  local rootfs_archive="${FILES_DIR}/debian-rootfs-${ARCH}.tar.xz"

  # Check if bundled in assets / APK cache
  if [ -f "${FILES_DIR}/assets/debian-rootfs.tar.xz" ]; then
    echo "[+] Using bundled rootfs archive from assets..."
    rootfs_archive="${FILES_DIR}/assets/debian-rootfs.tar.xz"
  elif [ ! -f "$rootfs_archive" ]; then
    echo "[+] Downloading minimal Debian rootfs archive..."
    if command -v curl >/dev/null 2>&1; then
      curl -L -f -o "$rootfs_archive" "$DEBIAN_ROOTFS_URL"
    elif command -v wget >/dev/null 2>&1; then
      wget -O "$rootfs_archive" "$DEBIAN_ROOTFS_URL"
    else
      echo "[-] Error: curl or wget is required to download Debian rootfs." >&2
      exit 1
    fi
  fi

  echo "[+] Extracting Debian rootfs (this may take a minute)..."
  tar -xJf "$rootfs_archive" -C "$ROOTFS_DIR" --exclude='./dev' || \
  tar -xf "$rootfs_archive" -C "$ROOTFS_DIR" --exclude='./dev'

  configure_rootfs
  echo "[✓] Debian bootstrap complete."
}

configure_rootfs() {
  echo "[+] Configuring networking and guest environment..."

  # Setup DNS nameserver resolution
  mkdir -p "${ROOTFS_DIR}/etc"
  cat <<'EOF' > "${ROOTFS_DIR}/etc/resolv.conf"
nameserver 1.1.1.1
nameserver 8.8.8.8
EOF

  cat <<'EOF' > "${ROOTFS_DIR}/etc/hosts"
127.0.0.1   localhost localhost.localdomain
::1         localhost ip6-localhost ip6-loopback
EOF

  # Setup environment profile
  cat <<'EOF' > "${ROOTFS_DIR}/etc/profile.d/artastudio.sh"
export LANG="C.UTF-8"
export LC_ALL="C.UTF-8"
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
EOF

  chmod +x "${ROOTFS_DIR}/etc/profile.d/artastudio.sh" 2>/dev/null || true
}

run_proot_command() {
  local proot_bin
  proot_bin="$(find_proot)"
  if [ -z "$proot_bin" ]; then
    echo "[-] Error: proot binary not found in PATH or ${BIN_DIR}." >&2
    echo "[-] Please install proot (e.g., 'pkg install proot' on Termux or supply static proot binary)." >&2
    exit 1
  fi

  local project_root
  project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

  # PRoot execution arguments:
  # -0: Fake root UID/GID
  # -r: Rootfs path
  # -b: Bind host paths (/dev, /proc, /sys, app workspace)
  # -w: Working directory
  "$proot_bin" \
    --rootfs="$ROOTFS_DIR" \
    --root-id \
    --cwd="$project_root" \
    --bind=/dev \
    --bind=/proc \
    --bind=/sys \
    --bind="${FILES_DIR}:/data" \
    --bind="${project_root}:${project_root}" \
    /bin/sh -c "$*"
}

start_server() {
  echo "[+] Starting ArtaStudio Node server in background via PRoot..."
  bootstrap_rootfs

  if is_server_running; then
    local pid
    pid="$(cat "$PID_FILE")"
    echo "[!] Server is already running with PID: $pid"
    return 0
  fi

  local proot_bin
  proot_bin="$(find_proot)"
  if [ -z "$proot_bin" ]; then
    echo "[-] Error: proot binary not found." >&2
    exit 1
  fi

  local project_root
  project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

  echo "[+] Launching Node process (port: $SERVER_PORT)..."
  nohup "$proot_bin" \
    --rootfs="$ROOTFS_DIR" \
    --root-id \
    --cwd="$project_root" \
    --bind=/dev \
    --bind=/proc \
    --bind=/sys \
    --bind="${FILES_DIR}:/data" \
    --bind="${project_root}:${project_root}" \
    /usr/bin/env PORT="$SERVER_PORT" NODE_ENV=production node "${project_root}/bin/artastudio.js" \
    > "$LOG_FILE" 2>&1 &

  local server_pid=$!
  echo "$server_pid" > "$PID_FILE"
  echo "[✓] ArtaStudio server spawned in background with PID: $server_pid"
  echo "[+] Logs available at: $LOG_FILE"
}

is_server_running() {
  if [ -f "$PID_FILE" ]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || echo "")"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

stop_server() {
  echo "[+] Stopping ArtaStudio server..."
  if [ -f "$PID_FILE" ]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || echo "")"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      sleep 1
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
      rm -f "$PID_FILE"
      echo "[✓] Server process $pid stopped."
      return 0
    fi
    rm -f "$PID_FILE"
  fi
  echo "[!] Server was not running."
}

status_server() {
  if is_server_running; then
    local pid
    pid="$(cat "$PID_FILE")"
    echo "[✓] ArtaStudio server is RUNNING (PID: $pid, Port: $SERVER_PORT)"
  else
    echo "[!] ArtaStudio server is STOPPED"
  fi
}

show_help() {
  cat <<EOF
Usage: $0 [command]

Commands:
  setup     Prepare Debian rootfs and directory structure
  start     Launch the ArtaStudio node server in background via PRoot
  stop      Stop the running server
  restart   Restart the server
  status    Check server running status and PID
  exec      Execute a command inside the PRoot Debian rootfs
  help      Display this help message

Environment Variables:
  FILES_DIR App internal files directory (Default: $DEFAULT_FILES_DIR)
  PORT      Server port (Default: 4000)
EOF
}

# Main Command Dispatcher
case "${1:-start}" in
  setup)
    bootstrap_rootfs
    ;;
  start)
    start_server
    ;;
  stop)
    stop_server
    ;;
  restart)
    stop_server
    sleep 1
    start_server
    ;;
  status)
    status_server
    ;;
  exec)
    shift
    run_proot_command "$@"
    ;;
  help|-h|--help)
    show_help
    ;;
  *)
    echo "Unknown command: $1" >&2
    show_help
    exit 1
    ;;
esac
