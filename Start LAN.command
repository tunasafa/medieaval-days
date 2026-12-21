#!/bin/sh
# Medieval Days LAN server, for macOS and Linux. Double-click it on a Mac; on Linux run
# sh "Start LAN.command" in this folder.
#
# Uses Node.js 18 or newer if this computer has it. Otherwise the first start downloads the
# current Node.js 24 LTS from nodejs.org into .runtime/node in this folder, checks it against
# the SHA-256 sums nodejs.org publishes, and uses that copy from then on. Nothing is installed
# elsewhere: deleting the folder removes everything.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
root=$(pwd)
runtime="$root/.runtime"
line=24

fail() {
    echo
    echo "$1"
    exit 1
}

# Does $1 run as Node.js 18 or newer?
usable() {
    major=$("$1" -p 'parseInt(process.versions.node, 10)' 2>/dev/null) || return 1
    [ "${major:-0}" -ge 18 ] 2>/dev/null
}

sha256() {
    if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d ' ' -f 1
    elif command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d ' ' -f 1
    else return 1
    fi
}

fetch_node() {
    case "$(uname -s)" in
        Darwin) os=darwin ;;
        Linux) os=linux ;;
        *) fail "This system has no ready-made Node.js. Install Node.js from https://nodejs.org/ and start again." ;;
    esac
    arch=$(uname -m)
    # A Terminal running under Rosetta reports x86_64 on an Apple processor.
    [ "$os" = darwin ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && arch=arm64
    case "$arch" in
        x86_64 | amd64) arch=x64 ;;
        arm64 | aarch64) arch=arm64 ;;
        *) fail "There is no ready-made Node.js for this processor ($arch). Install Node.js from https://nodejs.org/ and start again." ;;
    esac
    command -v curl >/dev/null 2>&1 || fail "curl is missing. Install Node.js from https://nodejs.org/ and start again."
    command -v tar >/dev/null 2>&1 || fail "tar is missing. Install Node.js from https://nodejs.org/ and start again."

    base="https://nodejs.org/dist/latest-v$line.x"
    work="$runtime/download"
    rm -rf "$work" && mkdir -p "$work" || fail "Could not write to $runtime."
    echo "First start: downloading Node.js $line for this computer (40 to 60 MB)..."
    curl -fsSL --retry 3 --connect-timeout 20 "$base/SHASUMS256.txt" -o "$work/SHASUMS256.txt" ||
        fail "Could not reach nodejs.org. Check the internet connection and start again."
    file=$(awk -v want="^node-v[0-9.]+-$os-$arch[.]tar[.]gz\$" '$2 ~ want { print $2; exit }' "$work/SHASUMS256.txt")
    expected=$(awk -v name="$file" '$2 == name { print $1; exit }' "$work/SHASUMS256.txt")
    [ -n "$file" ] && [ -n "$expected" ] || fail "nodejs.org lists no Node.js $line for $os-$arch."
    curl -fL --retry 3 --connect-timeout 20 --progress-bar "$base/$file" -o "$work/$file" ||
        fail "The download stopped. Check the internet connection and start again."
    actual=$(sha256 "$work/$file") || fail "This system cannot check the download (no shasum or sha256sum)."
    [ "$actual" = "$expected" ] || fail "The Node.js download was damaged. Start again to download it once more."
    tar -xzf "$work/$file" -C "$work" || fail "Could not unpack Node.js."
    # Only a complete, checked copy takes the place of the old one.
    rm -rf "$runtime/node" && mv "$work/${file%.tar.gz}" "$runtime/node" || fail "Could not set up Node.js in $runtime."
    rm -rf "$work"
    usable "$runtime/node/bin/node" || fail "The downloaded Node.js does not run on this computer. Install Node.js from https://nodejs.org/ and start again."
    echo "Node.js is ready."
}

if command -v node >/dev/null 2>&1 && usable node; then
    node=node
elif usable "$runtime/node/bin/node"; then
    node="$runtime/node/bin/node"
else
    fetch_node
    node="$runtime/node/bin/node"
fi
exec "$node" server.js --lan --open
