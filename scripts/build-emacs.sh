#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_DIR="$ROOT_DIR/vendor/emacs"
BUILD_DIR="$ROOT_DIR/build/emacs-build"
PREFIX="$ROOT_DIR/build/emacs"
JOBS="${EMACS_BUILD_JOBS:-2}"
SYSTEM="${MSYSTEM:-$(uname -s)}"

if [[ ! -f "$SOURCE_DIR/configure.ac" ]]; then
  echo "GNU Emacs submodule is missing. Run: git submodule update --init --recursive" >&2
  exit 1
fi

case "$SYSTEM" in
  MINGW*|MSYS*|UCRT64*)
    git -C "$SOURCE_DIR" config core.autocrlf false
    git -C "$SOURCE_DIR" checkout --force HEAD -- .
    ;;
esac

if [[ ! -x "$SOURCE_DIR/configure" ]]; then
  (cd "$SOURCE_DIR" && ./autogen.sh)
fi

rm -rf -- "$BUILD_DIR" "$PREFIX"
mkdir -p "$BUILD_DIR"
cd "$BUILD_DIR"

configure_args=(--prefix="$PREFIX" --without-all)
case "$SYSTEM" in
  MINGW*|MSYS*|UCRT64*)
    configure_args+=(--without-dbus --with-toolkit-scroll-bars)
    ;;
  Darwin)
    configure_args+=(--without-x --without-ns)
    ;;
  *)
    configure_args+=(--without-x)
    ;;
esac

"$SOURCE_DIR/configure" "${configure_args[@]}"
make -j"$JOBS"
make install

case "$SYSTEM" in
  MINGW*|MSYS*|UCRT64*)
    emacs_exe="$PREFIX/bin/emacs.exe"
    if [[ ! -f "$emacs_exe" ]]; then
      echo "GNU Emacs build did not produce $emacs_exe" >&2
      exit 1
    fi

    dependencies="$(ldd "$emacs_exe")"
    if grep -q "not found" <<< "$dependencies"; then
      echo "Unresolved GNU Emacs runtime dependencies:" >&2
      grep "not found" <<< "$dependencies" >&2
      exit 1
    fi
    while IFS= read -r dependency; do
      [[ -f "$dependency" ]] && cp "$dependency" "$PREFIX/bin/"
    done < <(sed -nE 's/.*=> ([^ ]+).*/\1/p' <<< "$dependencies" | grep -E '^/(mingw64|ucrt64)/' | sort -u)
    ;;
esac

echo "GNU Emacs installed to $PREFIX"
