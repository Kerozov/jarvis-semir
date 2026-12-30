#!/usr/bin/env bash
# Слага таблото на Jarvis на Ubuntu или Debian сървър. Пуска се като root:
#   bash install-server.sh jarvis.domain.bg
# Без домейн ползва безплатен адрес от вида 1-2-3-4.sslip.io.
# Пуснат втори път, слага програмата наново. Данните в /var/lib/jarvis не се пипат.
# Ключът за обновления се пита накрая. Може и да се подаде: UPDATE_KEY=github_pat_… bash install-server.sh …
set -euo pipefail
umask 022
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd /   # потребителят jarvis няма достъп до папката на root
APP=/opt/jarvis; DATA=/var/lib/jarvis; PORT=8787; STEP="проверката на сървъра"; TMP=""
stop() { trap - ERR; echo; echo "Спрях: $1"; exit 1; }
trap 'stop "нещо се обърка при $STEP. Последните редове по-горе казват какво. Оправи го и пусни същата команда пак."' ERR
trap '[ -z "$TMP" ] || rm -rf "$TMP"' EXIT
[ "$(id -u)" = 0 ] || stop "пусни го като root: sudo bash install-server.sh …"
command -v apt-get >/dev/null || stop "това е за Ubuntu или Debian."
for f in server/server.mjs server/start.mjs agent/agent.mjs; do [ -f "$HERE/$f" ] || stop "липсва $f. Пусни го от разархивираната папка."; done
# Друг сайт на същия сървър държи портове 80 и 443. По-добре да се каже сега, отколкото да остане наполовина.
BUSY="$(ss -Hltnp '( sport = :80 or sport = :443 )' 2>/dev/null | grep -v '"caddy"' | grep -o '(("[^"]*"' | tr -d '("' | sort -u | paste -sd ' ' - || true)"
[ -z "$BUSY" ] || stop "портове 80 и 443 вече се ползват от: $BUSY. Таблото иска сървър, на който няма друг сайт."

echo "1/5 Инсталирам нужното (около минута)…"; STEP="инсталирането на Caddy"
export DEBIAN_FRONTEND=noninteractive
# Нов сървър често се обновява сам точно в този момент: изчаква се, вместо да спре.
for i in 1 2 3 4 5 6; do if apt-get update -qq; then break; elif [ "$i" = 6 ]; then false; else sleep 10; fi; done
apt-get install -y -qq -o DPkg::Lock::Timeout=300 caddy curl ca-certificates xz-utils >/dev/null
timedatectl set-ntp true >/dev/null 2>&1 || true   # кодовете за вход зависят от верен часовник

STEP="намирането на адреса"
DOMAIN="${1:-$(cat /etc/jarvis-domain 2>/dev/null || true)}"; DOMAIN="${DOMAIN#*://}"; DOMAIN="${DOMAIN%%/*}"
if [ -z "$DOMAIN" ]; then IP="$(curl -4fsS --retry 3 https://checkip.amazonaws.com | tr -d '[:space:]')"; DOMAIN="${IP//./-}.sslip.io"; fi
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || stop "това не е домейн: $DOMAIN"

echo "2/5 Слагам програмата…"; STEP="слагането на програмата"
id jarvis >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin jarvis
install -d -o jarvis -g jarvis -m 700 "$DATA"; install -d "$APP/node"
if ! "$APP/node/bin/node" -e 'process.exit(+process.versions.node.split(".")[0]>=24?0:1)' 2>/dev/null; then
  case "$(uname -m)" in aarch64|arm64) ARCH=arm64 ;; *) ARCH=x64 ;; esac
  TMP="$(mktemp -d)"; LINE="$(curl -fsSL --retry 3 https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -- "-linux-$ARCH.tar.xz\$")"
  curl -fsSL --retry 3 "https://nodejs.org/dist/latest-v24.x/${LINE##* }" -o "$TMP/node.tar.xz"
  echo "${LINE%% *}  $TMP/node.tar.xz" | sha256sum -c - >/dev/null
  tar -xJf "$TMP/node.tar.xz" -C "$APP/node" --strip-components 1
fi
# Първо се копира встрани и чак тогава се сменя: няма място или прекъсне ли, старата програма е цяла. Папките са само код и се сменят изцяло,
# защото останал стар файл би карал таблото все да предлага „нова версия“. Датите на файловете се пазят: по тях се познава дали кодът е по-нов от този в GitHub.
rm -rf "$APP/nova"; install -d "$APP/nova"; cp -Rp "$HERE/server" "$HERE/agent" "$APP/nova/"
chown -R root:root "$APP"; chmod -R a+rX "$APP"
systemctl stop jarvis 2>/dev/null || true
for d in server agent; do rm -rf "${APP:?}/$d"; mv "$APP/nova/$d" "$APP/$d"; done; rmdir "$APP/nova"
rm -f "$DATA/versia.json" "$DATA/versia-kopie.json"   # сложената на ръка версия е с предимство пред изтеглените с „Обнови“
echo "$DOMAIN" > /etc/jarvis-domain

echo "3/5 Пускам таблото…"; STEP="пускането на таблото"
cat > /etc/systemd/system/jarvis.service <<UNIT
[Unit]
Description=Jarvis
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0
[Service]
User=jarvis
Environment=JARVIS_DATA=$DATA PORT=$PORT HOST=127.0.0.1 TRUST_PROXY=1 PUBLIC_URL=https://$DOMAIN JARVIS_TZ=Europe/Sofia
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
	reverse_proxy 127.0.0.1:$PORT {
		flush_interval -1
	}
}
CADDY
grep -qxF 'import /etc/caddy/jarvis.caddy' /etc/caddy/Caddyfile || printf '\nimport /etc/caddy/jarvis.caddy\n' >> /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || stop "настройката на Caddy не е наред. Виж: caddy validate --config /etc/caddy/Caddyfile"
if command -v ufw >/dev/null && [[ "$(ufw status)" == *'Status: active'* ]]; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
systemctl daemon-reload; systemctl enable jarvis caddy >/dev/null 2>&1; systemctl restart jarvis; systemctl reload-or-restart caddy

echo "4/5 Проверявам…"; STEP="проверката"
ok() { curl -fsS --max-time 5 "http://127.0.0.1:$PORT/api/hello" >/dev/null 2>&1; }
for _ in $(seq 40); do if ok; then break; fi; sleep 1; done
ok || stop "таблото не тръгна. Виж защо: journalctl -u jarvis -n 50"
WEB=1; curl -fsS --max-time 60 --retry 5 --retry-delay 5 --retry-all-errors "https://$DOMAIN/api/hello" >/dev/null 2>&1 || WEB=""

echo "5/5 Ключ за новите версии"; STEP="записването на ключа"
KEY="${UPDATE_KEY:-}"
if [ -z "$KEY" ] && [ -t 0 ]; then
  echo "Започва с github_pat_ и важи само за Jarvis. Постави го и натисни Enter (не се вижда, докато го поставяш)."
  read -rsp "Вече е сложен или ще е по-късно? Само Enter: " KEY || true; echo
fi
if [ -n "$KEY" ]; then
  # Ключът минава през входа, за да не остане в списъка с процесите.
  printf '%s\n' "$KEY" | runuser -u jarvis -- env JARVIS_DATA="$DATA" "$APP/node/bin/node" --disable-warning=ExperimentalWarning "$APP/server/server.mjs" update-key || echo "Ключът не е записан, всичко друго е готово. Слага се и от таблото: Още, Версия, Сложи ключа."
else echo "Без ключ засега. Слага се и от таблото: Още, Версия, Сложи ключа."; fi

echo; echo "Готово. Таблото е тук: https://$DOMAIN"
[ -n "$WEB" ] || printf 'Внимание: адресът още не отговаря. Провери две неща:\n  1. Домейнът сочи към този сървър.\n  2. Портове 80 и 443 са отворени.\nОправят ли се, таблото тръгва само.\n'
if [ -f "$DATA/KOD-ZA-NASTROIVANE.txt" ]; then echo "Код за първото настройване: $(cat "$DATA/KOD-ZA-NASTROIVANE.txt")"; else echo "Входът е същият като досега."; fi
