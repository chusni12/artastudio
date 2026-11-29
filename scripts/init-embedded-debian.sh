#!/usr/bin/env bash
# ==============================================================================
# ArtaStudio - Embedded Minimal Debian Rootfs Initializer & Bootstrapper
# Compatible with: Portable Linux, PRoot (Android / Termux), & Offline Containers
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Default Configuration
ROOTFS_DIR="${ROOTFS_DIR:-${WORKSPACE_ROOT}/rootfs-debian}"
DEBIAN_SUITE="${DEBIAN_SUITE:-bookworm}"
DEBIAN_MIRROR="${DEBIAN_MIRROR:-http://deb.debian.org/debian}"
NODE_VERSION="${NODE_VERSION:-20.18.0}"
APP_USER="${APP_USER:-artastudio}"
APP_UID="${APP_UID:-1001}"
APP_GID="${APP_GID:-1001}"
IN_PLACE=false
SKIP_DOWNLOAD=false
BUNDLE_APP=true

# Formatting helpers
info()  { echo -e "\033[1;34m[INFO]\033[0m $*"; }
ok()    { echo -e "\033[1;32m[OK]\033[0m $*"; }
warn()  { echo -e "\033[1;33m[WARN]\033[0m $*"; }
err()   { echo -e "\033[1;31m[ERROR]\033[0m $*" >&2; }

show_help() {
  cat << 'EOF'
ArtaStudio Embedded Debian Rootfs Initializer

Usage:
  ./scripts/init-embedded-debian.sh [options]

Options:
  -r, --rootfs <PATH>       Target rootfs directory (default: ./rootfs-debian)
  -s, --suite <SUITE>       Debian suite name: bookworm (12), bullseye (11), trixie (default: bookworm)
  -m, --mirror <URL>        Debian repository mirror (default: http://deb.debian.org/debian)
  -n, --node-version <VER>  Node.js LTS version to install (default: 20.18.0)
  -u, --user <NAME>         Non-root system user for ArtaStudio (default: artastudio)
      --uid <UID>           UID for ArtaStudio user (default: 1001)
      --in-place            Provision current environment directly (e.g. inside Docker/PRoot)
      --skip-download       Skip rootfs download/unpack if directory exists
      --no-bundle-app       Do not copy ArtaStudio application into rootfs
  -h, --help                Show this help message

Examples:
  # Bootstrap rootfs for PRoot / portable usage:
  ./scripts/init-embedded-debian.sh --rootfs /tmp/artastudio-rootfs

  # Run inside an existing minimal Debian container / PRoot session:
  ./scripts/init-embedded-debian.sh --in-place
EOF
}

# Parse Arguments
while [[ $# -gt 0 ]]; do
  case "$1" in
    -r|--rootfs)
      ROOTFS_DIR="$(realpath "$2")"
      shift 2
      ;;
    -s|--suite)
      DEBIAN_SUITE="$2"
      shift 2
      ;;
    -m|--mirror)
      DEBIAN_MIRROR="$2"
      shift 2
      ;;
    -n|--node-version)
      NODE_VERSION="$2"
      shift 2
      ;;
    -u|--user)
      APP_USER="$2"
      shift 2
      ;;
    --uid)
      APP_UID="$2"
      shift 2
      ;;
    --in-place)
      IN_PLACE=true
      ROOTFS_DIR="/"
      shift
      ;;
    --skip-download)
      SKIP_DOWNLOAD=true
      shift
      ;;
    --no-bundle-app)
      BUNDLE_APP=false
      shift
      ;;
    -h|--help)
      show_help
      exit 0
      ;;
    *)
      err "Unknown option: $1"
      show_help
      exit 1
      ;;
  esac
done

# Architecture detection
detect_arch() {
  local arch
  arch="$(uname -m)"
  case "$arch" in
    x86_64)
      DEB_ARCH="amd64"
      NODE_ARCH="x64"
      ;;
    aarch64|arm64)
      DEB_ARCH="arm64"
      NODE_ARCH="arm64"
      ;;
    armv7l|armhf)
      DEB_ARCH="armhf"
      NODE_ARCH="armv7l"
      ;;
    i386|i686)
      DEB_ARCH="i386"
      NODE_ARCH="x86"
      ;;
    *)
      err "Unsupported architecture: $arch"
      exit 1
      ;;
  esac
  info "Detected architecture: $arch (Debian: $DEB_ARCH, Node.js: $NODE_ARCH)"
}

# Download or bootstrap Debian rootfs
bootstrap_rootfs() {
  if [ "$IN_PLACE" = true ]; then
    info "Running in-place provisioning on current system."
    return 0
  fi

  if [ -d "$ROOTFS_DIR" ] && [ -f "$ROOTFS_DIR/etc/debian_version" ]; then
    info "Rootfs directory already contains Debian at $ROOTFS_DIR."
    if [ "$SKIP_DOWNLOAD" = true ]; then
      return 0
    fi
  fi

  mkdir -p "$ROOTFS_DIR"

  # Strategy 1: Check if debootstrap is available with root privileges
  if command -v debootstrap >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
    info "Bootstrapping minimal Debian ($DEBIAN_SUITE) using debootstrap..."
    debootstrap \
      --variant=minbase \
      --arch="$DEB_ARCH" \
      --components=main \
      --include=ca-certificates,curl,gnupg,xz-utils \
      "$DEBIAN_SUITE" \
      "$ROOTFS_DIR" \
      "$DEBIAN_MIRROR"
    ok "Debootstrap bootstrap completed."
    return 0
  fi

  # Strategy 2: Download pre-built official minimal Debian rootfs archive
  info "Downloading minimal Debian ($DEBIAN_SUITE) rootfs tarball..."
  local tarball_urls=(
    "https://raw.githubusercontent.com/debuerreotype/docker-debian-artifacts/dist-${DEB_ARCH}/${DEBIAN_SUITE}/slim/rootfs.tar.xz"
    "https://github.com/debuerreotype/docker-debian-artifacts/raw/dist-${DEB_ARCH}/${DEBIAN_SUITE}/rootfs.tar.xz"
    "https://cloud.debian.org/images/cloud/${DEBIAN_SUITE}/latest/debian-${DEBIAN_SUITE}-genericcloud-${DEB_ARCH}.tar.xz"
  )

  local tmp_archive
  tmp_archive="$(mktemp -t debian-rootfs-XXXXXX.tar.xz)"
  local downloaded=false

  for url in "${tarball_urls[@]}"; do
    info "Attempting download from: $url"
    if curl -fsSL --connect-timeout 15 --retry 2 "$url" -o "$tmp_archive"; then
      downloaded=true
      ok "Successfully downloaded rootfs tarball."
      break
    else
      warn "Download from $url failed, trying next mirror..."
    fi
  done

  if [ "$downloaded" = false ]; then
    err "Could not download Debian rootfs archive. Please provide a rootfs manually or install debootstrap."
    rm -f "$tmp_archive"
    exit 1
  fi

  info "Extracting rootfs to $ROOTFS_DIR..."
  tar -xpf "$tmp_archive" -C "$ROOTFS_DIR"
  rm -f "$tmp_archive"

  # Ensure DNS resolution works inside rootfs
  mkdir -p "$ROOTFS_DIR/etc"
  if [ -f /etc/resolv.conf ]; then
    cp -L /etc/resolv.conf "$ROOTFS_DIR/etc/resolv.conf" 2>/dev/null || true
  else
    printf "nameserver 1.1.1.1\nnameserver 8.8.8.8\n" > "$ROOTFS_DIR/etc/resolv.conf"
  fi

  ok "Debian rootfs initialized at $ROOTFS_DIR."
}

# Generate the provisioning script to run inside rootfs
create_inner_provisioner() {
  local target_script="$1"

  cat << INNER_EOF > "$target_script"
#!/usr/bin/env bash
# ArtaStudio Internal Rootfs Provisioning Script
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive
NODE_VERSION="${NODE_VERSION}"
NODE_ARCH="${NODE_ARCH}"
APP_USER="${APP_USER}"
APP_UID="${APP_UID}"
APP_GID="${APP_GID}"
DEBIAN_SUITE="${DEBIAN_SUITE}"

echo "[ArtaStudio-Provision] 1. Configuring APT package sources..."
cat << APT_EOF > /etc/apt/sources.list
deb http://deb.debian.org/debian ${DEBIAN_SUITE} main contrib non-free non-free-firmware
deb http://deb.debian.org/debian-security ${DEBIAN_SUITE}-security main contrib non-free non-free-firmware
deb http://deb.debian.org/debian ${DEBIAN_SUITE}-updates main contrib non-free non-free-firmware
APT_EOF

apt-get update -y

echo "[ArtaStudio-Provision] 2. Installing Bash, Git, and essential build tools..."
apt-get install -y --no-install-recommends \
  bash \
  curl \
  wget \
  git \
  ca-certificates \
  procps \
  net-tools \
  lsof \
  build-essential \
  python3 \
  make \
  gcc \
  g++ \
  xz-utils

echo "[ArtaStudio-Provision] 3. Installing Node.js LTS (v\${NODE_VERSION})..."
NODE_DIST_URL="https://nodejs.org/dist/v\${NODE_VERSION}/node-v\${NODE_VERSION}-linux-\${NODE_ARCH}.tar.xz"
TMP_NODE="/tmp/node-v\${NODE_VERSION}.tar.xz"

if curl -fsSL "\$NODE_DIST_URL" -o "\$TMP_NODE"; then
  tar -xJf "\$TMP_NODE" -C /usr/local --strip-components=1 --no-same-owner
  rm -f "\$TMP_NODE"
  echo "Node.js installed: \$(node -v) / npm \$(npm -v)"
else
  echo "[ArtaStudio-Provision] Fallback: Installing Node.js via Debian packages..."
  apt-get install -y nodejs npm
fi

echo "[ArtaStudio-Provision] 4. Creating non-root user '\${APP_USER}'..."
if ! getent group "\$APP_USER" >/dev/null 2>&1; then
  groupadd -g "\$APP_GID" "\$APP_USER" || groupadd "\$APP_USER"
fi

if ! id -u "\$APP_USER" >/dev/null 2>&1; then
  useradd -m -u "\$APP_UID" -g "\$APP_USER" -s /bin/bash "\$APP_USER"
fi

# Ensure user application directory exists
mkdir -p "/home/\${APP_USER}/app"
chown -R "\${APP_USER}:\${APP_USER}" "/home/\${APP_USER}"

echo "[ArtaStudio-Provision] 5. Configuring system PATH and environment..."
STANDARD_PATH="/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:/home/\${APP_USER}/.local/bin"

# System-wide environment
if [ -f /etc/environment ]; then
  sed -i '/^PATH=/d' /etc/environment || true
fi
echo "PATH=\"\${STANDARD_PATH}\"" >> /etc/environment

# Profile.d script for interactive and login shells
cat << 'PROFILE_EOF' > /etc/profile.d/artastudio.sh
export PATH="/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:/home/artastudio/.local/bin:$PATH"
export ARTASTUDIO_HOME="/home/artastudio/app"
export NODE_ENV="${NODE_ENV:-production}"
PROFILE_EOF
chmod +x /etc/profile.d/artastudio.sh

# User bashrc tuning
USER_BASHRC="/home/\${APP_USER}/.bashrc"
if [ -f "\$USER_BASHRC" ]; then
  if ! grep -q "artastudio" "\$USER_BASHRC"; then
    cat << 'BASHRC_EOF' >> "\$USER_BASHRC"

# ArtaStudio Environment
export PATH="/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:$HOME/.local/bin:$PATH"
export ARTASTUDIO_HOME="$HOME/app"
alias studio="cd $HOME/app && ./scripts/debian-entrypoint.sh"
alias studio-health="cd $HOME/app && ./scripts/debian-entrypoint.sh health"
BASHRC_EOF
  fi
fi

# Clean package cache
apt-get clean
rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

echo "[ArtaStudio-Provision] Provisioning completed successfully!"
INNER_EOF

  chmod +x "$target_script"
}

# Provisioning execution
execute_provisioning() {
  local provision_script

  if [ "$IN_PLACE" = true ]; then
    info "Provisioning current environment in-place..."
    provision_script="/tmp/artastudio-provision.sh"
    create_inner_provisioner "$provision_script"
    bash "$provision_script"
    rm -f "$provision_script"
    ok "In-place provisioning completed."
    return 0
  fi

  provision_script="$ROOTFS_DIR/tmp/artastudio-provision.sh"
  mkdir -p "$ROOTFS_DIR/tmp"
  create_inner_provisioner "$provision_script"

  info "Executing rootfs provisioning..."

  # Execution method A: chroot (requires root)
  if [ "$(id -u)" -eq 0 ] && command -v chroot >/dev/null 2>&1; then
    info "Running provisioning via chroot..."
    # Mount required kernel filesystems
    mkdir -p "$ROOTFS_DIR/proc" "$ROOTFS_DIR/sys" "$ROOTFS_DIR/dev"
    mount -t proc /proc "$ROOTFS_DIR/proc" 2>/dev/null || true
    mount --rbind /sys "$ROOTFS_DIR/sys" 2>/dev/null || true
    mount --rbind /dev "$ROOTFS_DIR/dev" 2>/dev/null || true

    chroot "$ROOTFS_DIR" /bin/bash /tmp/artastudio-provision.sh

    umount -l "$ROOTFS_DIR/proc" 2>/dev/null || true
    umount -l "$ROOTFS_DIR/sys" 2>/dev/null || true
    umount -l "$ROOTFS_DIR/dev" 2>/dev/null || true
    rm -f "$provision_script"
    ok "Provisioning via chroot completed."
    return 0
  fi

  # Execution method B: proot (unprivileged / Android Termux / user namespaces)
  if command -v proot >/dev/null 2>&1; then
    info "Running provisioning via PRoot..."
    proot -0 -r "$ROOTFS_DIR" -b /dev -b /proc -b /sys -w / /bin/bash /tmp/artastudio-provision.sh
    rm -f "$provision_script"
    ok "Provisioning via PRoot completed."
    return 0
  fi

  warn "Neither root chroot nor proot could be executed directly in this host environment."
  info "Provisioning script has been saved to: $ROOTFS_DIR/tmp/artastudio-provision.sh"
  info "To finalize inside PRoot or Docker container, run:"
  info "  proot -0 -r $ROOTFS_DIR -w / /bin/bash /tmp/artastudio-provision.sh"
}

# Bundle application files into rootfs
bundle_artastudio() {
  if [ "$BUNDLE_APP" = false ]; then
    return 0
  fi

  local target_app_dir
  if [ "$IN_PLACE" = true ]; then
    target_app_dir="/home/${APP_USER}/app"
  else
    target_app_dir="$ROOTFS_DIR/home/${APP_USER}/app"
  fi

  info "Bundling ArtaStudio codebase into: $target_app_dir"
  mkdir -p "$target_app_dir"

  # Copy codebase excluding rootfs build directories and heavy caches
  tar -cf - \
    --exclude="./rootfs*" \
    --exclude="./.git" \
    --exclude="./*.log" \
    -C "$WORKSPACE_ROOT" . | tar -xf - -C "$target_app_dir"

  # Ensure entrypoint is installed in standard locations
  if [ -f "$WORKSPACE_ROOT/scripts/debian-entrypoint.sh" ]; then
    mkdir -p "$target_app_dir/scripts"
    cp -f "$WORKSPACE_ROOT/scripts/debian-entrypoint.sh" "$target_app_dir/scripts/debian-entrypoint.sh"
    chmod +x "$target_app_dir/scripts/debian-entrypoint.sh"

    if [ "$IN_PLACE" = true ]; then
      cp -f "$WORKSPACE_ROOT/scripts/debian-entrypoint.sh" /usr/local/bin/artastudio-entrypoint
      chmod +x /usr/local/bin/artastudio-entrypoint
    else
      mkdir -p "$ROOTFS_DIR/usr/local/bin"
      cp -f "$WORKSPACE_ROOT/scripts/debian-entrypoint.sh" "$ROOTFS_DIR/usr/local/bin/artastudio-entrypoint"
      chmod +x "$ROOTFS_DIR/usr/local/bin/artastudio-entrypoint"
    fi
  fi

  # Adjust ownership for non-root user
  if [ "$(id -u)" -eq 0 ] && [ "$IN_PLACE" = false ]; then
    chown -R "${APP_UID}:${APP_GID}" "$target_app_dir" 2>/dev/null || true
  fi

  ok "ArtaStudio application files successfully bundled."
}

# Print summary and usage instructions
print_summary() {
  cat << EOF

================================================================================
   ARTASTUDIO EMBEDDED DEBIAN ROOTFS INITIALIZATION COMPLETE
================================================================================
Target Rootfs   : ${ROOTFS_DIR}
Debian Suite    : ${DEBIAN_SUITE} (${DEB_ARCH})
Node.js LTS     : v${NODE_VERSION} (${NODE_ARCH})
User / UID      : ${APP_USER} (${APP_UID})
Entrypoint      : /usr/local/bin/artastudio-entrypoint

HOW TO RUN:
1. Portable PRoot (Linux / Android Termux):
   proot -0 -r "${ROOTFS_DIR}" \\
     -b /dev -b /proc -b /sys \\
     -w "/home/${APP_USER}/app" \\
     /usr/local/bin/artastudio-entrypoint

2. Standard Chroot (Requires root):
   chroot "${ROOTFS_DIR}" /bin/bash -c "su - ${APP_USER} -c '/home/${APP_USER}/app/scripts/debian-entrypoint.sh'"

3. Container / Offline Bundle:
   Package with: tar -czpf artastudio-embedded-debian.tar.gz -C "${ROOTFS_DIR}" .
   Import with : docker import artastudio-embedded-debian.tar.gz artastudio:latest
================================================================================
EOF
}

main() {
  detect_arch
  bootstrap_rootfs
  execute_provisioning
  bundle_artastudio
  print_summary
}

main "$@"
