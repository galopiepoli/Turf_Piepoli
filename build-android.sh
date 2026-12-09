#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
destination="$(mkdir -p "$1" && cd "$1" && pwd)"
sdk="$2"
kit="$3"
ecj="$4"
key="$5"
compiler="$6"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
mkdir -p "$temp/classes" "$temp/dex" "$temp/pkg/assets"
cp ui/*.html ui/*.css ui/*.js ui/*.png "$temp/pkg/assets"
java -jar "$ecj" -source 8 -target 8 -proc:none -nowarn -bootclasspath "$sdk" -d "$temp/classes" android/src/ar/turfpiepoli/MainActivity.java
(cd "$temp/classes" && zip -q -r "$temp/classes.jar" .)
"$kit/d8" --min-api 24 --lib "$sdk" --output "$temp/dex" "$temp/classes.jar"
cp "$temp/dex/classes.dex" "$temp/pkg/"
for arch in arm64 amd64; do
    case "$arch" in
        arm64) abi=arm64-v8a; target=aarch64-linux-android ;;
        amd64) abi=x86_64; target=x86_64-linux-android ;;
    esac
    mkdir -p "$temp/pkg/lib/$abi"
    GOOS=android GOARCH="$arch" CGO_ENABLED=1 CC="$compiler/${target}24-clang" \
        go build -buildvcs=false -buildmode=c-shared -ldflags='-s -w -extldflags=-Wl,-z,max-page-size=16384' \
        -o "$temp/pkg/lib/$abi/libturf.so" .
    mv "$temp/pkg/lib/$abi/libturf.h" "$temp/"
done
"$kit/aapt2" compile --dir android/res -o "$temp/resources.zip"
"$kit/aapt2" link -I "$sdk" --manifest android/AndroidManifest.xml -o "$temp/base.apk" "$temp/resources.zip"
(cd "$temp/pkg" && zip -q -r "$temp/base.apk" classes.dex assets lib)
"$kit/zipalign" -f 4 "$temp/base.apk" "$temp/aligned.apk"
"$kit/apksigner" sign --ks "$key" --ks-key-alias turf --ks-pass env:TP_RELEASE_KEY_PASSWORD --v4-signing-enabled false --out "$temp/signed.apk" "$temp/aligned.apk"
"$kit/apksigner" verify --print-certs "$temp/signed.apk"
mv "$temp/signed.apk" "$destination/Turf-Piepoli-Android.apk"
