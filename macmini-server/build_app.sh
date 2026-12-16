#!/bin/bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

APP_NAME="ComboDrive Server.app"
APP_DIR="$DIR/$APP_NAME"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

echo "=========================================================="
echo "    🔨 Compilando ComboDrive Server.app para macOS"
echo "=========================================================="

rm -rf "$APP_DIR"
mkdir -p "$MACOS_DIR"
mkdir -p "$RESOURCES_DIR"
mkdir -p "$DIR/.module-cache"

# Copia Info.plist, ícones e interface HTML para os Recursos do App
cp "$DIR/app_src/Info.plist" "$CONTENTS_DIR/Info.plist"
cp "$DIR/app_src/ui.html" "$RESOURCES_DIR/ui.html"
[ -f "$DIR/app_src/AppIcon.icns" ] && cp "$DIR/app_src/AppIcon.icns" "$RESOURCES_DIR/AppIcon.icns"

# Compila o binário nativo Universal (Apple Silicon arm64 + Intel x86_64)
echo "Compilando para Apple Silicon (M1/M2/M3/M4 - arm64)..."
swiftc \
    -module-cache-path "$DIR/.module-cache" \
    -target arm64-apple-macos12.0 \
    -framework Cocoa \
    -framework WebKit \
    -O \
    "$DIR/app_src/main.swift" \
    -o "$DIR/bin_arm64"

echo "Compilando para Intel (x86_64)..."
swiftc \
    -module-cache-path "$DIR/.module-cache" \
    -target x86_64-apple-macos12.0 \
    -framework Cocoa \
    -framework WebKit \
    -O \
    "$DIR/app_src/main.swift" \
    -o "$DIR/bin_x86_64"

echo "Criando Binário Universal 2 com lipo..."
lipo -create -output "$MACOS_DIR/ComboDriveServer" "$DIR/bin_arm64" "$DIR/bin_x86_64"
chmod +x "$MACOS_DIR/ComboDriveServer"

rm -f "$DIR/bin_arm64" "$DIR/bin_x86_64"
rm -rf "$DIR/.module-cache"

echo ""
echo "=========================================================="
echo "    ✅ ComboDrive Server.app criado com sucesso!"
echo "    Localização: $APP_DIR"
echo "=========================================================="
