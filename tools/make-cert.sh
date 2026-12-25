#!/usr/bin/env bash
# Makes a self-signed certificate for this computer's current network addresses,
# so that phones on the same Wi-Fi can open the app over HTTPS. It is remade when
# the addresses change or it is about to expire. The key never leaves .cert/.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .cert && chmod 700 .cert

names="DNS:localhost,IP:127.0.0.1"
for address in $(hostname -I); do
  case "$address" in *:*) ;; *) names="$names,IP:$address" ;; esac
done

if [ "$(cat .cert/names 2>/dev/null)" != "$names" ] ||
  ! openssl x509 -checkend 86400 -noout -in .cert/cert.pem >/dev/null 2>&1; then
  (umask 077 && openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -noenc -days 90 \
    -subj "/CN=Pipcounter on this computer" -addext "subjectAltName=$names" \
    -addext "extendedKeyUsage=serverAuth" -addext "basicConstraints=critical,CA:FALSE" \
    -keyout .cert/key.pem -out .cert/cert.pem 2>/dev/null)
  echo "$names" >.cert/names
  echo "Made a new certificate for $names"
fi
