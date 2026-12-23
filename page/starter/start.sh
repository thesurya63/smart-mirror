#!/bin/bash
cd ~/mirror
( set -a; . ./key.env; exec ./venv/bin/python mirror.py ) > mirror.log 2>&1 &
until curl -s -o /dev/null http://127.0.0.1:8080/; do sleep 1; done
exec "$(command -v chromium || command -v chromium-browser)" --kiosk --noerrdialogs \
  --disable-infobars --no-first-run --password-store=basic http://127.0.0.1:8080/
