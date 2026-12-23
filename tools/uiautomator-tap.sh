#!/bin/bash
# E4c: localizar un elemento por texto/content-desc vía uiautomator (en vez
# de coordenadas a ojo) y tocar el centro real de sus bounds. Uso:
#   ./tools/uiautomator-tap.sh "texto a buscar" [adb-path]
# Vuelca la jerarquía de accesibilidad (incluye nodos del WebView si tiene
# accesibilidad activa), busca el primer nodo cuyo text/content-desc
# contenga la cadena dada (grep -i), calcula el centro de bounds="[x1,y1][x2,y2]"
# y lanza el tap. Imprime qué nodo encontró y las coordenadas usadas.
set -e
export MSYS_NO_PATHCONV=1
ADB="${2:-/c/AndroidSDK/platform-tools/adb.exe}"
QUERY="$1"
if [ -z "$QUERY" ]; then
  echo "Uso: $0 \"texto\" [ruta-adb]" >&2
  exit 1
fi

"$ADB" shell uiautomator dump /sdcard/ui-dump.xml >/dev/null
"$ADB" pull /sdcard/ui-dump.xml /tmp/ui-dump.xml >/dev/null 2>&1 || "$ADB" pull /sdcard/ui-dump.xml ./ui-dump-tmp.xml

DUMP_FILE="/tmp/ui-dump.xml"
[ -f "$DUMP_FILE" ] || DUMP_FILE="./ui-dump-tmp.xml"

# Coincidencia EXACTA del valor de text="" o content-desc="" (no
# substring) — "Barra" no debe engancharse con "Escanear código de
# barras". Si no hay coincidencia exacta, cae a substring como respaldo.
LINE=$(grep -o 'text="'"$QUERY"'"[^>]*bounds="\[[0-9,-]*\]\[[0-9,-]*\]"\|content-desc="'"$QUERY"'"[^>]*bounds="\[[0-9,-]*\]\[[0-9,-]*\]"' "$DUMP_FILE" | head -1)
if [ -z "$LINE" ]; then
  LINE=$(grep -o 'text="[^"]*"[^>]*bounds="\[[0-9,-]*\]\[[0-9,-]*\]"\|content-desc="[^"]*"[^>]*bounds="\[[0-9,-]*\]\[[0-9,-]*\]"' "$DUMP_FILE" | grep -i "$QUERY" | head -1)
fi

if [ -z "$LINE" ]; then
  echo "No se encontró ningún nodo que contenga: $QUERY" >&2
  echo "--- nodos con texto disponibles ---" >&2
  grep -o 'text="[^"]\+"' "$DUMP_FILE" | sort -u | head -40 >&2
  exit 2
fi

BOUNDS=$(echo "$LINE" | grep -o 'bounds="\[[0-9,-]*\]\[[0-9,-]*\]"' | head -1 | grep -o '\[[0-9,-]*\]')
X1=$(echo "$BOUNDS" | sed -n '1p' | tr -d '[]' | cut -d, -f1)
Y1=$(echo "$BOUNDS" | sed -n '1p' | tr -d '[]' | cut -d, -f2)
X2=$(echo "$BOUNDS" | sed -n '2p' | tr -d '[]' | cut -d, -f1)
Y2=$(echo "$BOUNDS" | sed -n '2p' | tr -d '[]' | cut -d, -f2)
CX=$(( (X1 + X2) / 2 ))
CY=$(( (Y1 + Y2) / 2 ))

echo "Nodo: $LINE"
echo "Centro: $CX,$CY"
"$ADB" shell input tap "$CX" "$CY"
