# `pico-wifi-debug` — Wireless ADB & 30W Charging Dev Toolkit for PICO Space Pro / PICO OS 6

A **zero-dependency**, cross-platform (`Windows` / `macOS` / `Linux`) wireless ADB & WebXR developer toolkit built for **PICO Space Pro (`PICO OS 6`)**, **PICO 4 Ultra**, and other standalone PICO headsets.

## Why This Tool Exists

Standard PC motherboard USB-A / USB-C 3.2 ports only supply `4.5W–15W`, whereas high-compute spatial headsets like the **PICO Space Pro require a 30W+ PD power source** to avoid draining the battery mid-session.

However, switching to Wi-Fi debugging on PICO OS 6 (especially from Windows) hits three frustrating roadblocks:
1. **PICO OS 6 strips stock Android's pairing-code service (`wifi_debugging_manager`):** On PICO OS `6.3.x`, `settings global adb_wifi_enabled` is locked to `0` by the OS, so Android Studio's QR / 6-digit pairing menu does not work out of the box — wireless ADB relies on TCP/IP port `5555` authenticated with your USB RSA key.
2. **Broken Windows `adb mdns services` (`adb discovery 0.0.0`):** On Windows without Apple Bonjour installed, `adb mdns services` returns empty even with `ADB_MDNS_OPENSCREEN=1`, failing to find your headset on the LAN.
3. **Dropped ADB Daemons & `unauthorized` Loops:** Short terminal scripts or IDE tasks that restart or exit `adb` mid-handshake kill the wireless TCP session before you can tap **"Allow"** inside the headset.

`pico-wifi-debug` solves all three in pure Node.js (`>= 18`, zero `npm install` packages required):
- **Auto-discovers any PICO headset on any subnet** via direct RFC-6762 UDP multicast mDNS (`_picoxrss2._tcp.local`) + PICO MAC OUI ARP resolution.
- **Pins `adb` server alive** as a detached background process with a 15-second auto-reconnect watchdog.
- **1-Click `USB → Wi-Fi (Port 5555)` Bootstrap:** Plug USB in for 5 seconds, click once, unplug from your PC, and plug straight into your **30W wall charger** — with live telemetry confirming `⚡ 30W Wall Charger Active`.
- **Wireless `adb reverse` WebXR Port Tunneling:** Forwards `http://localhost:<port>` over Wi-Fi ADB into **PICO Browser** so WebXR (`navigator.xr`) gets a valid Secure Context wirelessly **without** self-signed HTTPS certificate prompts!
- **Wireless APK Installer & Logcat Viewer:** Push `.apk` builds and inspect crash logs from the web dashboard (`http://localhost:8780`) or CLI.

---

## Requirements

- **Node.js 18+**
- **Android SDK Platform-Tools (`adb`)** — auto-detected from `PATH`, `ANDROID_HOME`, Android Studio default folders, Homebrew, or PICO Developer Center (or set `ADB_PATH=/path/to/adb`).
- PC and PICO headset on the **same local network** (PC on wired Ethernet + PICO on Wi-Fi to the same router works great).

---

## Quick Start

### Option 1: Web Dashboard (`http://localhost:8780`)
- **Windows:** Double-click `start-windows.bat` (or run `node src/server.mjs`)
- **macOS / Linux:** Run `./start-unix.sh` (or `node src/server.mjs`)

1. Enable **Developer Mode → USB Debugging** on your PICO headset (*Settings → General → About → tap Software Version 7 times*).
2. Plug your headset into your PC via USB-C for **5 seconds** (accept *"Allow USB debugging"* + *"Always allow"* in the headset).
3. Click **`🔌 1-Click USB → Wi-Fi (Port 5555)`** in the dashboard.
4. Once the green **`✅ WI-FI ADB LIVE`** badge appears, **unplug USB from your PC and plug into your 30W wall charger**!

*(Note: Port `5555` stays active across headset sleep/wake cycles and only resets if the headset is completely powered off or rebooted.)*

### Option 2: CLI Usage

```bash
# Start persistent Wireless ADB Hub & Dashboard (:8780)
node src/cli.mjs serve

# Check live wireless status, IP discovery, battery % & 30W charger state
node src/cli.mjs status

# 5-second USB -> Wi-Fi switchover
node src/cli.mjs usb-to-wifi

# Auto-discover & reconnect over Wi-Fi
node src/cli.mjs connect

# Tunnel local WebXR dev server (e.g. Vite :5175) over Wi-Fi & open in PICO Browser
node src/cli.mjs reverse 5175
node src/cli.mjs open http://localhost:5175/

# Install an Android / PICO Spatial SDK APK wirelessly
node src/cli.mjs install path/to/app-debug.apk

# View recent logcat wirelessly
node src/cli.mjs logcat MyAppTag
```

## Privacy & Security

- Zero external npm dependencies and zero cloud calls.
- Runtime device metadata (your headset's learned LAN IP and MAC address) is cached locally in `config/device-state.json`, which is `.gitignore`d by default so personal network/device identifiers are never committed to Git.

## License

[MIT](./LICENSE)
