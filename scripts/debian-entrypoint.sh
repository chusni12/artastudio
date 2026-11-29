#!/usr/bin/env bash
# ==============================================================================
# ArtaStudio - Debian Container & PRoot Entrypoint Script
# Starts backend daemon (node server/index.js), probes ports, and exposes health check
# ==============================================================================
set -euo pipefail

# Configuration with environment defaults
ARTASTUDIO_PORT="${ARTASTUDIO_PORT:-${PORT:-4000}}"
ARTASTUDIO_HOST="${ARTASTUDIO_HOST:-${HOST:-0.0.0.0}}"
AUTO_PORT_PROBE="${AUTO_PORT_PROBE:-true}"
MAX_PORT_PROBES="${MAX_PORT_PROBES:-50}"
HEALTH_WAIT_RETRIES="${HEALTH_WAIT_RETRIES:-30}"
HEALTH_WAIT_INTERVAL="${HEALTH_WAIT_INTERVAL:-1}"
PID_FILE="${PID_FILE:-/tmp/artastudio.pid}"
STATUS_FILE="${STATUS_FILE:-/tmp/artastudio-health.json}"

# Text formatting
info()  { echo -e "\033[1;34m[ArtaStudio]\033[0m $*"; }
ok()    { echo -e "\033[1;32m[ArtaStudio]\033[0m $*"; }
warn()  { echo -e "\033[1;33m[ArtaStudio:WARN]\033[0m $*"; }
err()   { echo -e "\033[1;31m[ArtaStudio:ERROR]\033[0m $*" >&2; }

# Locate Application Directory
find_app_dir() {
  local candidates=(
    "${ARTASTUDIO_HOME:-}"
    "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
    "/home/artastudio/app"
    "/app"
    "$(pwd)"
  )

  for dir in "${candidates[@]}"; do
    if [ -n "$dir" ] && [ -f "$dir/package.json" ]; then
      echo "$dir"
      return 0
    fi
  done

  echo "$(pwd)"
}

APP_DIR="$(find_app_dir)"
cd "$APP_DIR"

# Check if PATH contains standard system & node directories
export PATH="/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:${HOME:-/home/artastudio}/.local/bin:${PATH}"

# Check port availability using Node.js net module or fallback to /proc / ss
is_port_in_use() {
  local target_port="$1"
  if command -v node >/dev/null 2>&1; then
    node -e '
      const net = require("net");
      const port = parseInt(process.argv[1], 10);
      const server = net.createServer();
      server.once("error", (err) => {
        if (err.code === "EADDRINUSE" || err.code === "EACCES") {
          process.exit(0); // Port is occupied
        }
        process.exit(2);
      });
      server.listen(port, "0.0.0.0", () => {
        server.close(() => process.exit(1)); // Port is available
      });
    ' "$target_port" >/dev/null 2>&1
    local res=$?
    [ $res -eq 0 ] && return 0
    [ $res -eq 1 ] && return 1
  fi

  # Fallback to lsof / ss / netstat
  if command -v lsof >/dev/null 2>&1; then
    lsof -i ":${target_port}" >/dev/null 2>&1 && return 0 || return 1
  elif command -v ss >/dev/null 2>&1; then
    ss -tulpn | grep -q ":${target_port} " && return 0 || return 1
  fi

  return 1
}

# Automatically probe and find a free port
probe_available_port() {
  local candidate_port="$ARTASTUDIO_PORT"
  local attempts=0

  if [ "$AUTO_PORT_PROBE" != "true" ]; then
    export PORT="$candidate_port"
    export ARTASTUDIO_PORT="$candidate_port"
    return 0
  fi

  info "Probing network port ${candidate_port}..."
  while [ $attempts -lt "$MAX_PORT_PROBES" ]; do
    if is_port_in_use "$candidate_port"; then
      warn "Port ${candidate_port} is currently in use or unavailable."
      candidate_port=$((candidate_port + 1))
      attempts=$((attempts + 1))
    else
      if [ $attempts -gt 0 ]; then
        ok "Assigned next available free port: ${candidate_port}"
      else
        ok "Port ${candidate_port} is available."
      fi
      export PORT="$candidate_port"
      export ARTASTUDIO_PORT="$candidate_port"
      return 0
    fi
  done

  err "Exceeded maximum port probes (${MAX_PORT_PROBES}). Could not allocate free port."
  exit 1
}

# Health Check Client
perform_health_check() {
  local target_port="${1:-${ARTASTUDIO_PORT}}"
  local health_url="http://127.0.0.1:${target_port}/api/health"

  if command -v curl >/dev/null 2>&1; then
    local res
    if res=$(curl -s -f -m 5 "$health_url" 2>/dev/null); then
      echo "$res"
      return 0
    fi
  elif command -v wget >/dev/null 2>&1; then
    local res
    if res=$(wget -q -O - --timeout=5 "$health_url" 2>/dev/null); then
      echo "$res"
      return 0
    fi
  elif command -v node >/dev/null 2>&1; then
    local res
    if res=$(node -e '
      const http = require("http");
      const port = parseInt(process.argv[1], 10);
      const req = http.get({ host: "127.0.0.1", port, path: "/api/health", timeout: 4000 }, (res) => {
        let body = "";
        res.on("data", chunk => body += chunk);
        res.on("end", () => {
          if (res.statusCode === 200) {
            console.log(body);
            process.exit(0);
          } else {
            process.exit(1);
          }
        });
      });
      req.on("error", () => process.exit(1));
      req.on("timeout", () => { req.destroy(); process.exit(1); });
    ' "$target_port" 2>/dev/null); then
      echo "$res"
      return 0
    fi
  fi

  return 1
}

# Wait for backend server to become healthy
wait_for_server_health() {
  local target_port="$1"
  local pid="$2"
  local retries=0

  info "Waiting for ArtaStudio backend to respond on http://127.0.0.1:${target_port}/api/health..."
  while [ $retries -lt "$HEALTH_WAIT_RETRIES" ]; do
    # Verify process is still alive
    if ! kill -0 "$pid" 2>/dev/null; then
      err "Backend process (PID: $pid) terminated unexpectedly before responding to health check."
      return 1
    fi

    local output
    if output=$(perform_health_check "$target_port"); then
      echo "$output" > "$STATUS_FILE"
      ok "Health check verified! Backend is operational."
      return 0
    fi

    sleep "$HEALTH_WAIT_INTERVAL"
    retries=$((retries + 1))
  done

  warn "Health check timed out after ${HEALTH_WAIT_RETRIES} seconds."
  return 1
}

# Ensure server entrypoint file exists (node server/index.js)
prepare_server_entrypoint() {
  # If server/index.js already exists, we are ready
  if [ -f "server/index.js" ]; then
    SERVER_ENTRY="server/index.js"
    return 0
  fi

  # If server/index.ts exists, bundle or compile to server/index.js
  if [ -f "server/index.ts" ]; then
    info "Preparing backend executable (server/index.js from TypeScript sources)..."

    # Try esbuild if available
    if command -v npx >/dev/null 2>&1 && npx --no-install esbuild --version >/dev/null 2>&1; then
      info "Compiling server/index.ts -> server/index.js with esbuild..."
      if npx esbuild server/index.ts --bundle --platform=node --format=esm --packages=external --outfile=server/index.js 2>/dev/null; then
        SERVER_ENTRY="server/index.js"
        ok "Successfully compiled server/index.js."
        return 0
      fi
    fi

    # Check if tsx is available to generate or run directly
    if [ -f "node_modules/tsx/dist/cli.mjs" ] || command -v tsx >/dev/null 2>&1; then
      SERVER_ENTRY="server/index.ts"
      return 0
    fi
  fi

  # Fallback to bin/artastudio.js if available
  if [ -f "bin/artastudio.js" ]; then
    SERVER_ENTRY="bin/artastudio.js"
    return 0
  fi

  SERVER_ENTRY="server/index.js"
}

# Launch the ArtaStudio backend daemon
start_daemon() {
  local run_in_background="${1:-false}"

  probe_available_port
  prepare_server_entrypoint

  info "Starting ArtaStudio backend daemon on port ${ARTASTUDIO_PORT}..."
  info "Application root: ${APP_DIR}"
  info "Target executable: ${SERVER_ENTRY}"

  # Build client assets if missing and Vite is available
  if [ ! -d "client/dist" ] && [ -f "client/index.html" ]; then
    if command -v npx >/dev/null 2>&1; then
      info "Frontend client bundle not found. Building Vite assets..."
      npx vite build client || warn "Vite client build skipped or failed; continuing in API mode."
    fi
  fi

  # Command selection: node server/index.js is primary
  local run_cmd=()
  if [ "$SERVER_ENTRY" = "server/index.js" ]; then
    run_cmd=(node "server/index.js")
  elif [ "$SERVER_ENTRY" = "server/index.ts" ]; then
    if [ -f "node_modules/tsx/dist/cli.mjs" ]; then
      run_cmd=(node "node_modules/tsx/dist/cli.mjs" "server/index.ts")
    else
      run_cmd=(npx tsx "server/index.ts")
    fi
  else
    run_cmd=(node "$SERVER_ENTRY")
  fi

  # Trap signals for graceful shutdown
  cleanup() {
    info "Received termination signal. Gracefully shutting down ArtaStudio..."
    if [ -n "${SERVER_PID:-}" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
      kill -TERM "$SERVER_PID" 2>/dev/null || true
      wait "$SERVER_PID" 2>/dev/null || true
    fi
    rm -f "$PID_FILE" "$STATUS_FILE"
    ok "ArtaStudio stopped cleanly."
    exit 0
  }

  trap cleanup SIGINT SIGTERM SIGHUP

  # Spawn server process
  export PORT="${ARTASTUDIO_PORT}"
  export ARTASTUDIO_PORT="${ARTASTUDIO_PORT}"

  "${run_cmd[@]}" &
  SERVER_PID=$!
  echo "$SERVER_PID" > "$PID_FILE"

  # Perform startup health check probe
  if wait_for_server_health "$ARTASTUDIO_PORT" "$SERVER_PID"; then
    cat << EOF

================================================================================
   ARTASTUDIO DAEMON ONLINE (Debian / PRoot / Container)
================================================================================
  ➜ Web Studio URL : http://${ARTASTUDIO_HOST}:${ARTASTUDIO_PORT}
  ➜ Health Check   : http://127.0.0.1:${ARTASTUDIO_PORT}/api/health
  ➜ WebSocket      : ws://${ARTASTUDIO_HOST}:${ARTASTUDIO_PORT}
  ➜ Process PID    : ${SERVER_PID}
  ➜ Status File    : ${STATUS_FILE}
================================================================================
EOF
  else
    warn "Server started with PID ${SERVER_PID}, but health check probe was unconfirmed."
  fi

  if [ "$run_in_background" = true ]; then
    info "Daemon running in background (PID: ${SERVER_PID})."
    return 0
  fi

  # Wait on the foreground server process
  wait "$SERVER_PID" || true
  rm -f "$PID_FILE" "$STATUS_FILE"
}

# Main command dispatcher
case "${1:-start}" in
  health|healthcheck|--health|--health-check|-h)
    target_port="${2:-${ARTASTUDIO_PORT}}"
    if result=$(perform_health_check "$target_port"); then
      echo -e "\033[1;32m[HEALTHCHECK OK]\033[0m: $result"
      exit 0
    else
      echo -e "\033[1;31m[HEALTHCHECK FAILED]\033[0m: Port $target_port is not responding."
      exit 1
    fi
    ;;

  probe)
    probe_available_port
    echo "Allocated port: ${ARTASTUDIO_PORT}"
    exit 0
    ;;

  daemon)
    start_daemon true
    ;;

  start)
    start_daemon false
    ;;

  shell|bash|sh)
    info "Launching shell inside Debian environment..."
    exec /bin/bash
    ;;

  *)
    # Arbitrary command execution
    exec "$@"
    ;;
esac
