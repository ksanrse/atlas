#!/usr/bin/env bash
# The own Mac has no autoconf or automake, which `audiopus_sys` needs to build
# the Opus it carries. Build the same version from its release tarball, which
# ships `configure`, once into the runner's cache, and point the crate at it.
set -euo pipefail

version=1.3.1
sha256=65b58e1e25b2a114157014736a3d9dfeaad8d41be1c8179866f144a2fb44ff9d
prefix="$HOME/cache/opus-$version"

if [ ! -f "$prefix/lib/libopus.a" ]; then
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  curl -fsSL "https://downloads.xiph.org/releases/opus/opus-$version.tar.gz" -o "$work/opus.tar.gz"
  echo "$sha256  $work/opus.tar.gz" | shasum -a 256 -c -
  tar -xzf "$work/opus.tar.gz" -C "$work"
  cd "$work/opus-$version"
  ./configure --prefix="$prefix" --disable-shared --disable-doc --disable-extra-programs --with-pic
  make -j"$(sysctl -n hw.ncpu 2>/dev/null || nproc)"
  make install
fi

{
  echo "OPUS_LIB_DIR=$prefix/lib"
  echo "OPUS_STATIC=1"
} >>"$GITHUB_ENV"
