#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKIP_DESKTOP=0
SKIP_CLOUD=0
VERIFY=0

for arg in "$@"; do
  case "$arg" in
    --skip-desktop) SKIP_DESKTOP=1 ;;
    --skip-cloud) SKIP_CLOUD=1 ;;
    --verify) VERIFY=1 ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: ./setup.sh [--skip-desktop] [--skip-cloud] [--verify]" >&2
      exit 1
      ;;
  esac
done

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: missing required tool '$1'. $2" >&2
    exit 1
  fi
}

install_deps() {
  local dir="$1"
  local label="$2"
  if [[ ! -d "$dir" ]]; then
    echo "Warning: skipping $label (folder not found: $dir)" >&2
    return
  fi
  echo ""
  echo "=== Installing dependencies: $label ==="
  (
    cd "$dir"
    if [[ -f package-lock.json ]]; then
      if ! npm ci; then
        echo "Warning: npm ci failed in $label; retrying with npm install..." >&2
        npm install
      fi
    else
      npm install
    fi
  )
}

echo "=== Murali Traders Monorepo Setup ==="
require_cmd node "Install Node.js 22 LTS+ from https://nodejs.org/"
require_cmd npm "Install Node.js 22 LTS+ (includes npm) from https://nodejs.org/"

NODE_VER="$(node -v)"
echo "Node version: $NODE_VER"
echo "npm version:  $(npm -v)"
NODE_MAJOR="${NODE_VER#v}"
NODE_MAJOR="${NODE_MAJOR%%.*}"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "Warning: Node.js 22+ is recommended (detected $NODE_VER)." >&2
fi

if command -v git >/dev/null 2>&1 && [[ -d "$REPO_ROOT/.git" ]]; then
  if git -C "$REPO_ROOT" lfs version >/dev/null 2>&1; then
    echo ""
    echo "=== Pulling Git LFS binary assets ==="
    git -C "$REPO_ROOT" lfs pull || echo "Warning: git lfs pull failed; check Git LFS if assets look missing." >&2
  else
    echo "Warning: Git LFS not installed. Run 'git lfs install && git lfs pull' for binary assets (.ico, .png, .xlsx)." >&2
  fi
fi

DESKTOP_DIR="$REPO_ROOT/billing software"
CLOUD_DIR="$REPO_ROOT/murali-traders-cloud"

if [[ "$SKIP_DESKTOP" -eq 0 ]]; then
  install_deps "$DESKTOP_DIR" "billing software (Desktop App)"
fi

if [[ "$SKIP_CLOUD" -eq 0 ]]; then
  install_deps "$CLOUD_DIR" "murali-traders-cloud (Cloud Licensing)"
  if [[ -f "$CLOUD_DIR/.env.example" && ! -f "$CLOUD_DIR/.env.local" ]]; then
    cp "$CLOUD_DIR/.env.example" "$CLOUD_DIR/.env.local"
    echo ""
    echo "Created murali-traders-cloud/.env.local from .env.example."
    echo "Edit it with your DATABASE_URL, ADMIN_INITIAL_*, and AUTH_SECRET before running cloud scripts."
  elif [[ -f "$CLOUD_DIR/.env.local" ]]; then
    echo ""
    echo "murali-traders-cloud/.env.local already exists (left unchanged)."
  fi
fi

if [[ "$VERIFY" -eq 1 ]]; then
  if [[ "$SKIP_DESKTOP" -eq 0 && -d "$DESKTOP_DIR" ]]; then
    echo ""
    echo "=== Verifying billing software ==="
    (cd "$DESKTOP_DIR" && npm run typecheck && npm test && npm run build)
  fi
  if [[ "$SKIP_CLOUD" -eq 0 && -d "$CLOUD_DIR" ]]; then
    echo ""
    echo "=== Verifying murali-traders-cloud ==="
    (cd "$CLOUD_DIR" && npm run typecheck)
  fi
fi

echo ""
echo "=== Setup Complete ==="
echo "Desktop app (run in 2 terminals):"
echo '  Terminal 1: cd "billing software" && npm run dev'
echo '  Terminal 2: cd "billing software" && npm run desktop:dev'
echo "Cloud dashboard:"
echo "  1. Update murali-traders-cloud/.env.local"
echo "  2. cd murali-traders-cloud && npm run db:push && npm run init-admin && npm run dev"
echo "Full guide: SETUP.md"
