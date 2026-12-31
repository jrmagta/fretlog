#!/usr/bin/env bash
# Runs an isolated fretlog stack and drives it. See SKILL.md.
set -euo pipefail

skill=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(git -C "$skill" rev-parse --show-toplevel)
# One instance per checkout, so two worktrees never share a stack
id=$(printf %s "$root" | sha1sum | cut -c1-8)
project=fretlog_verify_$id
state=${VERIFY_STATE:-/tmp/$project}
cache=${VERIFY_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/verify-fretlog}

die() { echo "verify: $*" >&2; exit 1; }
compose() { podman-compose -p "$project" -f "$state/compose.yml" "$@"; }

harness() {
  local version
  version=$(node -p "require('$root/e2e/package-lock.json').packages['node_modules/playwright'].version")
  if [ "$(node -p "require('$cache/node_modules/playwright/package.json').version" 2>/dev/null)" != "$version" ]; then
    mkdir -p "$cache"
    npm install --prefix "$cache" --no-audit --no-fund --no-save "playwright@$version"
  fi
  "$cache/node_modules/.bin/playwright" install chromium >/dev/null
}

wait_for() {
  timeout 180 sh -c "until curl -sf -o /dev/null $1; do sleep 1; done" || { compose logs; die "$1 never answered"; }
}

up() {
  [ ! -e "$state/env" ] || die "an instance is already recorded in $state; run '$0 down' first"
  harness
  mkdir -p "$state"
  local web api db
  read -r web api db <<<"$(node -e 'const n=require("net");const s=[0,1,2].map(()=>n.createServer().listen(0));setImmediate(()=>{console.log(s.map(x=>x.address().port).join(" "));s.forEach(x=>x.close())})')"
  # The repo's own compose file, with loopback ports of our own and absolute paths
  sed -e "s/\"3000:3000\"/\"127.0.0.1:$api:3000\"/" \
      -e "s/\"5173:5173\"/\"127.0.0.1:$web:5173\"/" \
      -e "s/\"5435:5432\"/\"127.0.0.1:$db:5432\"/" \
      -e "s#\(build: \|- \)\./#\1$root/#" \
      "$root/docker-compose.yml" > "$state/compose.yml"
  for port in "$web" "$api" "$db"; do
    grep -q "127.0.0.1:$port:" "$state/compose.yml" || die "docker-compose.yml changed its port lines; update up() in $0"
  done
  printf 'WEB_URL=http://localhost:%s\nAPI_URL=http://localhost:%s\nDB_PORT=%s\nPROJECT=%s\n' \
    "$web" "$api" "$db" "$project" > "$state/env"
  compose up -d --build db backend frontend
  wait_for "http://localhost:$api/api/health"
  wait_for "http://localhost:$web/api/health"
  echo "ready: web http://localhost:$web  api http://localhost:$api  project $project"
}

load() {
  [ -e "$state/env" ] || die "no instance; run '$0 up'"
  set -a; . "$state/env"; set +a
}

doctor() {
  load
  local service
  for service in db backend frontend; do
    [ "$(podman inspect -f '{{.State.Running}}' "${project}_${service}_1" 2>/dev/null)" = true ] \
      || die "${project}_${service}_1 is not running"
  done
  podman port "${project}_frontend_1" 5173/tcp | grep -q ":${WEB_URL##*:}$" || die "the web port is not ours"
  [ "$(podman inspect -f '{{range .Mounts}}{{if eq .Destination "/app/src"}}{{.Source}}{{end}}{{end}}' "${project}_backend_1")" = "$root/backend/src" ] \
    || die "the backend is not serving this checkout"
  [ "$(curl -sf "$API_URL/api/health")" = '{"ok":true}' ] || die "the API or its database is unhealthy"
  curl -sf "$WEB_URL/" | grep -q '<div id="root">' || die "the frontend does not serve the app"
  [ "$(curl -sf "$WEB_URL/api/health")" = '{"ok":true}' ] || die "the frontend does not proxy to the API"
  echo "healthy: $WEB_URL (commit $(git -C "$root" rev-parse --short HEAD), project $project)"
}

drive() {
  [ -f "$skill/drive/${1:-}.mjs" ] || die "usage: $0 drive <$(cd "$skill/drive" && ls ./*.mjs | sed 's#^\./##;s/\.mjs$//' | grep -v '^lib$' | tr '\n' '|' | sed 's/|$//')>"
  load
  local out=${YAGURA_EVIDENCE:-${VERIFY_EVIDENCE:-/tmp/verify-fretlog-evidence}}/$1
  mkdir -p "$out"
  NODE_PATH="$cache/node_modules" EVIDENCE="$out" node "$skill/drive/$1.mjs" 2>&1 | tee "$out/transcript.txt"
}

down() {
  [ -e "$state/compose.yml" ] || { echo "nothing to take down"; return 0; }
  compose down -v >/dev/null 2>&1 || true
  podman rmi "localhost/${project}_backend" "localhost/${project}_frontend" >/dev/null 2>&1 || true
  [ -z "$(podman ps -aq --filter "name=^${project}_")" ] || die "containers of $project are still there"
  rm -rf "$state"
  echo "down: $project removed"
}

case ${1:-} in
  up) up ;;
  doctor) doctor ;;
  drive) drive "${2:-}" ;;
  down) down ;;
  run) # up, doctor, drive each named feature on fresh data, down
    shift
    [ $# -gt 0 ] || die "usage: $0 run <feature>..."
    [ ! -e "$state/env" ] || die "an instance is already recorded in $state; run '$0 down' first"
    trap down EXIT
    up; doctor
    for feature; do drive "$feature"; done ;;
  *) die "usage: $0 up|doctor|drive <feature>|down|run <feature>..." ;;
esac
