#!/usr/bin/env bash
# Слага таблото на Jarvis на Ubuntu или Debian сървър. Пуска се като root:
#   bash install-server.sh jarvis.domain.bg
# Без домейн ползва безплатен адрес от вида 1-2-3-4.sslip.io.
# Пуснат втори път, обновява програмата. Данните в /var/lib/jarvis не се пипат.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP=/opt/jarvis; DATA=/var/lib/jarvis
[ "$(id -u)" = 0 ] || { echo "Пусни го като root (sudo bash install-server.sh …)."; exit 1; }
[ -f "$HERE/server/server.mjs" ] || { echo "Пусни го от разархивираната папка."; exit 1; }
DOMAIN="${1:-$(cat /etc/jarvis-domain 2>/dev/null || true)}"
echo "1/4 Инсталирам нужното…"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq; apt-get install -y -qq caddy curl ca-certificates xz-utils >/dev/null
if [ -z "$DOMAIN" ]; then IP="$(curl -4fsS https://checkip.amazonaws.com | tr -d '[:space:]')"; DOMAIN="${IP//./-}.sslip.io"; fi
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Това не е домейн: $DOMAIN"; exit 1; }
echo "$DOMAIN" > /etc/jarvis-domain
echo "2/4 Слагам програмата…"
id jarvis >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin jarvis
install -d -o jarvis -g jarvis -m 700 "$DATA"; install -d "$APP/node"
if ! "$APP/node/bin/node" -e 'process.exit(+process.versions.node.split(".")[0]>=24?0:1)' 2>/dev/null; then
  case "$(uname -m)" in aarch64|arm64) ARCH=arm64 ;; *) ARCH=x64 ;; esac
  TMP="$(mktemp -d)"; LINE="$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -- "-linux-$ARCH.tar.xz\$")"
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/${LINE##* }" -o "$TMP/node.tar.xz"
  echo "${LINE%% *}  $TMP/node.tar.xz" | sha256sum -c - >/dev/null
  tar -xJf "$TMP/node.tar.xz" -C "$APP/node" --strip-components 1
fi
cp -R "$HERE/server" "$HERE/agent" "$APP/"
rm -f "$DATA/versia.json"   # ръчно сложената версия е с предимство пред изтеглените с „Обнови“
chown -R root:root "$APP"; chmod -R a+rX "$APP"
echo "3/4 Пускам таблото…"
cat > /etc/systemd/system/jarvis.service <<UNIT
[Unit]
Description=Jarvis
After=network-online.target
Wants=network-online.target
[Service]
User=jarvis
Environment=JARVIS_DATA=$DATA PORT=8787 HOST=127.0.0.1 TRUST_PROXY=1 PUBLIC_URL=https://$DOMAIN JARVIS_TZ=Europe/Sofia
ExecStart=$APP/node/bin/node $APP/server/start.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA
UMask=0077
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/caddy/jarvis.caddy <<CADDY
$DOMAIN {
	reverse_proxy 127.0.0.1:8787 {
		flush_interval -1
	}
}
CADDY
grep -qxF 'import /etc/caddy/jarvis.caddy' /etc/caddy/Caddyfile || printf '\nimport /etc/caddy/jarvis.caddy\n' >> /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || { echo "Настройката на Caddy не е наред. Виж: caddy validate --config /etc/caddy/Caddyfile"; exit 1; }
if command -v ufw >/dev/null && [[ "$(ufw status)" == *'Status: active'* ]]; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
systemctl daemon-reload; systemctl enable jarvis >/dev/null 2>&1; systemctl restart jarvis; systemctl reload-or-restart caddy
echo "4/4 Проверявам…"
for _ in $(seq 20); do curl -fsS http://127.0.0.1:8787/api/hello >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:8787/api/hello >/dev/null || { echo "Таблото не тръгна. Виж: journalctl -u jarvis -n 50"; exit 1; }
curl -fsS --max-time 60 --retry 5 --retry-delay 5 --retry-all-errors "https://$DOMAIN/api/hello" >/dev/null 2>&1 || echo "Внимание: https://$DOMAIN още не отговаря. Провери дали домейнът сочи към този сървър и дали портове 80 и 443 са отворени."
echo; echo "Таблото е тук: https://$DOMAIN"
[ ! -f "$DATA/KOD-ZA-NASTROIVANE.txt" ] || echo "Код за първото настройване: $(cat "$DATA/KOD-ZA-NASTROIVANE.txt")"
