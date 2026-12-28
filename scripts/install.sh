#!/usr/bin/env bash
set -euo pipefail

REPO="mibuchik/tavi-code"
TAG="${1:-latest}"
BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"

if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then
  echo "tavi-code prebuilt installer supports Linux x86_64. Build from source: https://github.com/$REPO" >&2
  exit 1
fi

if [[ "$TAG" == "latest" ]]; then
  TAG="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
fi
VER="${TAG#v}"
BASE="https://github.com/$REPO/releases/download/$TAG"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

curl -fsSL "$BASE/SHA256SUMS.txt" -o "$TMP_DIR/SHA256SUMS.txt"

# Historical releases use a different archive and executable name.
for BINARY in tavi xall; do
  ASSET="${BINARY}-code-${VER}-linux-x64.tar.gz"
  EXPECTED="$(awk -v name="$ASSET" '$2 == name || $2 == "*" name {print $1}' "$TMP_DIR/SHA256SUMS.txt")"
  if [[ -n "$EXPECTED" ]]; then break; fi
done
if [[ ! "$EXPECTED" =~ ^[0-9a-f]{64}$ ]]; then
  echo "[tavi-code] Missing or invalid SHA-256 for Linux x64 ($TAG)" >&2
  exit 1
fi
echo "[tavi-code] Downloading $ASSET ($TAG)..."
curl -fsSL "$BASE/$ASSET" -o "$TMP_DIR/$ASSET"
ACTUAL="$(sha256sum "$TMP_DIR/$ASSET" | awk '{print $1}')"
if [[ -z "$EXPECTED" || "$EXPECTED" != "$ACTUAL" ]]; then
  echo "SHA-256 verification failed! expected=$EXPECTED actual=$ACTUAL" >&2
  exit 1
fi

tar -xzf "$TMP_DIR/$ASSET" -C "$TMP_DIR" "$BINARY"
mkdir -p "$BIN_DIR"
install -m 755 "$TMP_DIR/$BINARY" "$BIN_DIR/tavi"
if [[ ! -e "$BIN_DIR/xall" && ! -L "$BIN_DIR/xall" ]]; then
  ln -s tavi "$BIN_DIR/xall"
fi
echo "[tavi-code] Installed $TAG (SHA-256 verified) -> $BIN_DIR/tavi"
