#!/bin/bash
# Double-clic : lance le serveur local (la caméra ne marche pas depuis file://) et ouvre l'application dans Chrome.
cd "$(dirname "$0")" || exit 1
PORT=8771
NODE="$(command -v node || ls /opt/homebrew/bin/node /usr/local/bin/node 2>/dev/null | head -1)"
[ -z "$NODE" ] && { osascript -e 'display dialog "Node.js est introuvable." buttons {"OK"}' >/dev/null 2>&1; exit 1; }
if ! curl -s -o /dev/null "http://localhost:$PORT/"; then
  "$NODE" serveur-local.js "$PORT" >/dev/null 2>&1 &
  for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null "http://localhost:$PORT/" && break; sleep 0.5; done
fi
open -a "Google Chrome" "http://localhost:$PORT/" 2>/dev/null || open "http://localhost:$PORT/"   
echo "SEB-SYNTHFOU : http://localhost:$PORT/"
wait
