#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-5177}"
HOST="127.0.0.1"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="$ROOT_DIR/.server"
LOG_FILE="$LOG_DIR/dev-server-${PORT}.log"
PID_FILE="$LOG_DIR/dev-server-${PORT}.pid"
URL="http://$HOST:$PORT/"

cd "$ROOT_DIR"

port_listener_pids() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | sort -u || true
    return
  fi

  if command -v ss >/dev/null 2>&1; then
    ss -H -ltnp "sport = :$PORT" 2>/dev/null \
      | grep -oE 'pid=[0-9]+' \
      | cut -d= -f2 \
      | sort -u || true
    return
  fi

  echo "Could not inspect port $PORT. Install lsof or ss and try again." >&2
  exit 1
}

pid_label() {
  ps -p "$1" -o args= 2>/dev/null | sed 's/^[[:space:]]*//' | cut -c 1-160 || true
}

is_browser_pid() {
  local label
  label="$(pid_label "$1" | tr '[:upper:]' '[:lower:]')"
  [[ "$label" =~ (chrome|chromium|google-chrome|brave|firefox|msedge|microsoft-edge|opera|safari|vivaldi) ]]
}

server_listener_pids() {
  local pid
  while IFS= read -r pid; do
    [[ "$pid" =~ ^[0-9]+$ ]] || continue
    [[ "$pid" == "$$" ]] && continue

    if is_browser_pid "$pid"; then
      echo "Skipping browser process on port $PORT: pid $pid ($(pid_label "$pid"))" >&2
      continue
    fi

    echo "$pid"
  done < <(port_listener_pids)
}

stop_port_listeners() {
  local pids=()
  local remaining=()

  mapfile -t pids < <(server_listener_pids)
  if ((${#pids[@]} == 0)); then
    echo "No server-side process is listening on port $PORT."
    return
  fi

  echo "Stopping server-side process(es) on port $PORT:"
  for pid in "${pids[@]}"; do
    echo "  pid $pid: $(pid_label "$pid")"
  done

  kill -TERM "${pids[@]}" 2>/dev/null || true

  for _ in {1..20}; do
    sleep 0.1
    mapfile -t remaining < <(server_listener_pids)
    ((${#remaining[@]} == 0)) && return
  done

  mapfile -t remaining < <(server_listener_pids)
  if ((${#remaining[@]} > 0)); then
    echo "Force-stopping remaining server-side process(es) on port $PORT:"
    for pid in "${remaining[@]}"; do
      echo "  pid $pid: $(pid_label "$pid")"
    done
    kill -KILL "${remaining[@]}" 2>/dev/null || true
  fi
}

assert_port_available() {
  local blockers=()
  mapfile -t blockers < <(port_listener_pids)

  if ((${#blockers[@]} == 0)); then
    return
  fi

  echo "Port $PORT is still occupied; refusing to start a second server." >&2
  for pid in "${blockers[@]}"; do
    echo "  pid $pid: $(pid_label "$pid")" >&2
  done
  exit 1
}

start_server() {
  local server_pid
  local listeners=()

  mkdir -p "$LOG_DIR"
  : > "$LOG_FILE"

  if command -v setsid >/dev/null 2>&1; then
    setsid node scripts/serve-demo.mjs "$PORT" --strict >"$LOG_FILE" 2>&1 </dev/null &
  else
    nohup node scripts/serve-demo.mjs "$PORT" --strict >"$LOG_FILE" 2>&1 </dev/null &
  fi

  server_pid=$!
  printf '%s\n' "$server_pid" > "$PID_FILE"

  for _ in {1..40}; do
    if ! kill -0 "$server_pid" 2>/dev/null; then
      echo "Server failed to start. Recent log output:" >&2
      tail -n 80 "$LOG_FILE" >&2 || true
      exit 1
    fi

    mapfile -t listeners < <(server_listener_pids)
    if ((${#listeners[@]} > 0)); then
      break
    fi

    sleep 0.1
  done

  if ((${#listeners[@]} == 0)); then
    echo "Server process started, but port $PORT was not confirmed listening." >&2
    echo "Recent log output:" >&2
    tail -n 80 "$LOG_FILE" >&2 || true
    exit 1
  fi

  echo "Started Chakra Box Plot demo server."
  echo "Local URL: $URL"
  echo "Server PID: $server_pid"
  echo "Logs: $LOG_FILE"

  disown "$server_pid" 2>/dev/null || true
}

stop_port_listeners
sleep 1
assert_port_available
start_server
