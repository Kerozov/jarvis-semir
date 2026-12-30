#!/usr/bin/env bash
# Инсталира програмата на Jarvis на Mac (или Linux). Без администраторски права.
# Пуска се с командата от таблото: Още, Компютри, Свържи.
set -euo pipefail
main() {
  local URL="__URL__" CODE="${JARVIS_CODE:-}" HOME_DIR="$HOME/.jarvis" OS ARCH NODE LINE FILE SUM TMP
  [ -n "$CODE" ] || { echo "Липсва код. Копирай цялата команда от таблото."; exit 1; }
  case "$(uname -s)" in Darwin) OS=darwin ;; Linux) OS=linux ;; *) echo "Тази команда е за Mac."; exit 1 ;; esac
  case "$(uname -m)" in arm64|aarch64) ARCH=arm64 ;; *) ARCH=x64 ;; esac
  # Terminal под Rosetta казва x86_64 и на Mac с Apple чип.
  if [ "$OS" = darwin ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ]; then ARCH=arm64; fi
  mkdir -p "$HOME_DIR"; chmod 700 "$HOME_DIR"
  NODE="$HOME_DIR/node/bin/node"
  if ! "$NODE" -e 'process.exit(+process.versions.node.split(".")[0]>=24?0:1)' 2>/dev/null; then
    echo "1/3 Свалям Node (само за Jarvis)…"
    TMP="$(mktemp -d)"
    LINE="$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -- "-$OS-$ARCH.tar.gz\$")"
    SUM="${LINE%% *}"; FILE="${LINE##* }"
    curl -fsSL "https://nodejs.org/dist/latest-v24.x/$FILE" -o "$TMP/node.tar.gz"
    if command -v shasum >/dev/null; then echo "$SUM  $TMP/node.tar.gz" | shasum -a 256 -c - >/dev/null; else echo "$SUM  $TMP/node.tar.gz" | sha256sum -c - >/dev/null; fi
    mkdir -p "$HOME_DIR/node"; tar -xzf "$TMP/node.tar.gz" -C "$HOME_DIR/node" --strip-components 1
  fi
  echo "2/3 Свързвам компютъра с таблото…"
  # Новото се слага чак когато всичко е наред. Дотогава старата програма, ако има такава, си върви.
  curl -fsSL "$URL/agent/agent.mjs" -o "$HOME_DIR/agent.nova.mjs"
  "$NODE" --check "$HOME_DIR/agent.nova.mjs" 2>/dev/null || { echo "Програмата се свали повредена. Пусни командата пак."; exit 1; }
  J_URL="$URL" J_CODE="$CODE" J_DIR="$HOME_DIR" "$NODE" --input-type=module -e '
    import { readFileSync, writeFileSync } from "node:fs";
    const e = process.env, f = e.J_DIR + "/config.json"; let old = {}; try { old = JSON.parse(readFileSync(f, "utf8")); } catch {}
    const r = await fetch(e.J_URL + "/agent/pair", { method: "POST", body: JSON.stringify({ code: e.J_CODE }) }), o = await r.json();
    if (!r.ok) { console.error(o.error); process.exit(1); }
    writeFileSync(f, JSON.stringify({ work: old.work, url: e.J_URL, token: o.token, name: o.name, path: e.PATH }, null, 2), { mode: 0o600 });'
  rm -f "$HOME_DIR/proba.json" "$HOME_DIR/obnova.json"; mv -f "$HOME_DIR/agent.nova.mjs" "$HOME_DIR/agent.mjs"
  echo "3/3 Пускам програмата…"
  if [ "$OS" = darwin ]; then
    local P="$HOME/Library/LaunchAgents/bg.jarvis.agent.plist"
    mkdir -p "$HOME/Library/LaunchAgents"
    # Програмата се пуска направо, за да важи за нея достъпът до чатовете (Full Disk Access).
    cat > "$P" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>bg.jarvis.agent</string>
<key>ProgramArguments</key><array><string>$NODE</string><string>$HOME_DIR/agent.mjs</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>5</integer>
<key>StandardErrorPath</key><string>$HOME_DIR/error.log</string>
</dict></plist>
PLIST
    launchctl bootout "gui/$(id -u)/bg.jarvis.agent" 2>/dev/null || true
    for _ in 1 2 3 4 5; do launchctl bootstrap "gui/$(id -u)" "$P" 2>/dev/null && break; sleep 1; done
    launchctl print "gui/$(id -u)/bg.jarvis.agent" >/dev/null || { echo "Не успях да пусна програмата. Прати снимка на този прозорец."; exit 1; }
  else
    mkdir -p "$HOME/.config/systemd/user"
    printf '[Unit]\nDescription=Jarvis\n[Service]\nExecStart=%s %s\nRestart=always\nRestartSec=5\n[Install]\nWantedBy=default.target\n' "$NODE" "$HOME_DIR/agent.mjs" > "$HOME/.config/systemd/user/jarvis.service"
    systemctl --user daemon-reload && systemctl --user enable jarvis.service && systemctl --user restart jarvis.service
  fi
  local C=0; PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
  command -v claude >/dev/null || { echo "Внимание: не намирам Claude Code на този компютър."; C=1; }
  command -v codex >/dev/null || { echo "Внимание: не намирам Codex на този компютър."; C=1; }
  [ $C = 0 ] || echo "Инсталирай липсващото и влез в акаунта. Jarvis ще го открие сам до минута."
  echo "Готово. Виж таблото: $URL"
}
main
