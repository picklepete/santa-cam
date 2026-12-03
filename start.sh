#!/bin/zsh
# Start the Santa cam server and open OBS with camera access for its browser sources.
# OBS's built-in browser refuses the camera unless OBS is launched with these flags,
# and --startvirtualcam switches the virtual camera on straight away.
#
#   ./start.sh         control panel on this Mac only
#   ./start.sh --lan   also reachable from your phone on the same Wi-Fi
cd "${0:A:h}"
LOG="$PWD/server.log"

HOST=127.0.0.1
if [[ "$1" == "--lan" ]]; then
  HOST=0.0.0.0
fi

if curl -s -o /dev/null http://127.0.0.1:8765/; then
  if [[ "$HOST" == "0.0.0.0" ]]; then
    echo "The Santa cam server is already running. Stop it first to restart it with --lan:"
    echo "  pkill -f 'node server.js'"
    exit 1
  fi
else
  HOST=$HOST nohup node server.js > "$LOG" 2>&1 &
  sleep 0.7
fi
cat "$LOG" 2>/dev/null

if pgrep -x OBS > /dev/null; then
  echo "OBS is already running. If the overlay shows nothing, quit OBS and run this again."
  exit 0
fi

open -a OBS --args --enable-media-stream --use-fake-ui-for-media-stream --startvirtualcam
echo "OBS started with the virtual camera on."
