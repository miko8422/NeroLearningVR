#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  autoConnectWireless,
  bootstrapUsbToWifi,
  fetchRecentLogcat,
  inspectPicoOs6WifiSettings,
  installApkWirelessly,
  listAdbDevices,
  openUrlOnHeadset,
  pairWirelessDevice,
  runAdb,
  runWirelessDiagnostic,
  setupReversePort,
} from './adbManager.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const [, , cmd = 'help', ...args] = process.argv;

function getFlagValue(flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : null;
}

async function main() {
  switch (cmd) {
    case 'serve':
    case 'hub': {
      const child = spawn(process.execPath, [path.join(__dirname, 'server.mjs')], {
        stdio: 'inherit',
      });
      child.on('exit', (code) => process.exit(code ?? 0));
      break;
    }

    case 'status':
    case 'scan': {
      const full = cmd === 'scan' || args.includes('--full');
      const overrideIp = getFlagValue('--ip');
      const diag = await runWirelessDiagnostic({ fullPortScan: full, overrideIp });
      console.log(JSON.stringify(diag, null, 2));
      break;
    }

    case 'usb-to-wifi': {
      const port = Number(getFlagValue('--port') || args[0] || 5555);
      console.log(`[pico-wifi-debug] Bootstrapping USB PICO headset -> Wireless ADB (port ${port})...`);
      const res = await bootstrapUsbToWifi({ port });
      console.log(JSON.stringify(res, null, 2));
      process.exitCode = res.ok ? 0 : 1;
      break;
    }

    case 'connect': {
      const target = args[0] && !args[0].startsWith('--') ? args[0] : null;
      if (target && target.includes(':')) {
        const res = await runAdb(['connect', target]);
        console.log(JSON.stringify(res, null, 2));
      } else {
        const res = await autoConnectWireless({ overrideIp: target || getFlagValue('--ip') });
        console.log(JSON.stringify(res, null, 2));
        process.exitCode = res.ok ? 0 : 1;
      }
      break;
    }

    case 'pair': {
      const [hostPort, code] = args;
      if (!hostPort || !code) {
        console.error('Usage: pico-wifi-debug pair <ip:pairingPort> <6-digit-code>');
        process.exit(1);
      }
      const res = await pairWirelessDevice(hostPort, code);
      console.log(JSON.stringify(res, null, 2));
      if (res.ok) {
        console.log(JSON.stringify(await autoConnectWireless(), null, 2));
      }
      break;
    }

    case 'reverse': {
      const port = args[0];
      if (!port) {
        console.error('Usage: pico-wifi-debug reverse <port>   (e.g. 5173 or 5175)');
        process.exit(1);
      }
      const res = await setupReversePort(port);
      console.log(JSON.stringify(res, null, 2));
      process.exitCode = res.ok ? 0 : 1;
      break;
    }

    case 'open': {
      const url = args[0];
      if (!url) {
        console.error('Usage: pico-wifi-debug open <url>   (e.g. http://localhost:5175/)');
        process.exit(1);
      }
      const res = await openUrlOnHeadset(url);
      console.log(JSON.stringify(res, null, 2));
      break;
    }

    case 'install': {
      const apk = args[0];
      if (!apk) {
        console.error('Usage: pico-wifi-debug install <path/to/app.apk>');
        process.exit(1);
      }
      console.log(`[pico-wifi-debug] Installing ${apk} over wireless ADB...`);
      const res = await installApkWirelessly(apk);
      console.log(JSON.stringify(res, null, 2));
      process.exitCode = res.ok ? 0 : 1;
      break;
    }

    case 'logcat': {
      const tag = args[0] || '';
      const res = await fetchRecentLogcat(tag, 80);
      if (res.ok) console.log(res.logs);
      else console.error(res.error);
      break;
    }

    case 'probe-os6': {
      const devs = await listAdbDevices();
      const active = devs.find((d) => d.state === 'device');
      if (!active) {
        console.error('No active ADB device connected.');
        process.exit(1);
      }
      console.log(JSON.stringify(await inspectPicoOs6WifiSettings(active.serial), null, 2));
      break;
    }

    default:
      console.log(`PICO Wireless ADB & WebXR Dev Toolkit (v1.0.0)
Usage: node src/cli.mjs <command> [options]

Commands:
  serve                 Launch persistent Wireless ADB Daemon + Web UI (http://localhost:8780)
  status [--ip <ip>]    Fast wireless reachability, mDNS, battery/30W charger & ADB check
  scan   [--ip <ip>]    Full 1024-65535 TCP + ADB CNXN/STLS protocol classification scan
  usb-to-wifi [port]    5-second USB -> Wi-Fi switchover (pins ADB daemon alive so auth succeeds!)
  connect [ip[:port]]   Auto-discover PICO headset on LAN and connect wirelessly
  pair <ip:port> <code> Pair using 6-digit Android Wireless Debugging code
  reverse <port>        Tunnel headset localhost:<port> -> PC localhost:<port> over Wi-Fi!
  open <url>            Open URL inside PICO Browser wirelessly
  install <app.apk>     Install APK wirelessly (-r -g)
  logcat [tag]          Print recent logcat lines wirelessly`);
  }
}

main();
