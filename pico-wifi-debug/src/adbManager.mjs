import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { resolveAdbBinary } from './adbResolver.mjs';
import {
  discoverPicoViaMdns,
  findPicoFromArp,
  getLocalIPv4Interfaces,
  normalizeMac,
  pingHost,
  scanPicoTcpPorts,
} from './networkScanner.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_DIR = path.resolve(__dirname, '../config');
const STATE_FILE = path.join(CONFIG_DIR, 'device-state.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function loadSavedState() {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  if (fs.existsSync(STATE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    } catch {}
  }
  return {
    picoIp: null,
    picoMac: null,
    lastAdbPort: 5555,
    lastModel: null,
    os6Audit: null,
    updatedAt: null,
  };
}

export function saveState(patch) {
  const next = { ...loadSavedState(), ...patch, updatedAt: new Date().toISOString() };
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2));
  return next;
}

/**
 * Keeps the ADB server running as a detached background process so wireless
 * TCP/TLS sessions never drop when terminal commands or scripts exit.
 */
export async function ensurePersistentAdbServer() {
  const adb = resolveAdbBinary();
  if (!adb) return { ok: false, error: 'ADB binary not found. Install Android Platform-Tools or set ADB_PATH.' };
  try {
    const child = spawn(adb, ['start-server'], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
      env: { ...process.env, ADB_MDNS_OPENSCREEN: '1' },
    });
    child.unref();
    await sleep(600);
    return { ok: true, adbPath: adb };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function runAdb(args, timeoutMs = 15000) {
  const adb = resolveAdbBinary();
  if (!adb) {
    return {
      ok: false,
      stdout: '',
      stderr: 'ADB not found. Download Android SDK Platform-Tools or set the ADB_PATH environment variable.',
    };
  }
  await ensurePersistentAdbServer();
  try {
    const { stdout, stderr } = await execFileAsync(adb, args, {
      timeout: timeoutMs,
      windowsHide: true,
      env: { ...process.env, ADB_MDNS_OPENSCREEN: '1' },
    });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err) {
    return {
      ok: false,
      stdout: (err.stdout || '').trim(),
      stderr: (err.stderr || err.message || '').trim(),
    };
  }
}

export async function listAdbDevices() {
  let res = await runAdb(['devices', '-l']);
  if (res.stdout.split(/\r?\n/).length <= 1) {
    await sleep(1200);
    res = await runAdb(['devices', '-l']);
  }
  const lines = res.stdout.split(/\r?\n/).slice(1).filter((l) => l.trim());
  return lines.map((line) => {
    const parts = line.trim().split(/\s+/);
    const serial = parts[0];
    const state = parts[1] || 'unknown';
    const modelMatch = line.match(/model:(\S+)/);
    const deviceMatch = line.match(/device:(\S+)/);
    return {
      serial,
      state,
      isWireless: serial.includes(':'),
      model: modelMatch ? modelMatch[1] : null,
      productDevice: deviceMatch ? deviceMatch[1] : null,
      raw: line.trim(),
    };
  });
}

export async function inspectPicoOs6WifiSettings(serial) {
  const cmd = [
    'ip -f inet addr show wlan0 | grep "inet "',
    'cat /sys/class/net/wlan0/address 2>/dev/null',
    'echo "---SETTINGS---"',
    'settings get global adb_enabled',
    'settings get global adb_wifi_enabled',
    'echo "---PROPS---"',
    'getprop ro.product.model',
    'getprop ro.build.display.id',
    'getprop service.adb.tcp.port',
    'getprop service.adb.tls.port',
  ].join('; ');

  const res = await runAdb(['-s', serial, 'shell', cmd]);
  if (!res.ok) return { ok: false, error: res.stderr || res.stdout };

  const sections = res.stdout.split(/---SETTINGS---|---PROPS---/);
  const netBlock = (sections[0] || '').trim();
  const ipMatch = netBlock.match(/inet\s+(\d+\.\d+\.\d+\.\d+)/);
  const macMatch = netBlock.match(/([0-9a-f]{2}:){5}[0-9a-f]{2}/i);
  const settingsLines = (sections[1] || '').trim().split(/\r?\n/);
  const propLines = (sections[2] || '').trim().split(/\r?\n/);

  const audit = {
    auditedAt: new Date().toISOString(),
    wlanIp: ipMatch ? ipMatch[1] : null,
    wlanMac: macMatch ? normalizeMac(macMatch[0]) : null,
    adbEnabled: settingsLines[0] || null,
    adbWifiEnabled: settingsLines[1] || null,
    model: propLines[0] || null,
    osBuild: propLines[1] || null,
    serviceAdbTcpPort: propLines[2] || null,
    serviceAdbTlsPort: propLines[3] || null,
  };

  saveState({
    ...(audit.wlanIp ? { picoIp: audit.wlanIp } : {}),
    ...(audit.wlanMac ? { picoMac: audit.wlanMac } : {}),
    ...(audit.model ? { lastModel: audit.model } : {}),
    os6Audit: audit,
  });
  return { ok: true, audit };
}

export async function getHeadsetTelemetry(serial) {
  const res = await runAdb([
    '-s',
    serial,
    'shell',
    'dumpsys battery | grep -E "level|AC powered|USB powered|temperature"; echo "---WIFI---"; dumpsys wifi | grep "mWifiInfo" | head -n 1',
  ]);
  if (!res.ok) return null;

  const out = res.stdout;
  const num = (re) => {
    const m = out.match(re);
    return m ? Number(m[1]) : null;
  };
  const bool = (re) => {
    const m = out.match(re);
    return m ? m[1] === 'true' : false;
  };
  const rssiMatch = out.match(/RSSI:\s*(-?\d+)/);

  return {
    serial,
    batteryPercent: num(/level:\s*(\d+)/),
    tempCelsius: num(/temperature:\s*(\d+)/) != null ? +(num(/temperature:\s*(\d+)/) / 10).toFixed(1) : null,
    acChargerPowered: bool(/AC powered:\s*(true|false)/),
    usbPowered: bool(/USB powered:\s*(true|false)/),
    wifiRssiDbm: rssiMatch ? Number(rssiMatch[1]) : null,
  };
}

/**
 * Resolves the headset's current Wi-Fi IP across any LAN via:
 *   1. Manual override -> 2. Active Wireless ADB -> 3. Multicast mDNS -> 4. ARP MAC -> 5. Saved IP
 */
export async function resolveHeadsetIp({ overrideIp = null, devices = [] } = {}) {
  const saved = loadSavedState();
  if (overrideIp) {
    return { ip: overrideIp, mac: saved.picoMac, source: 'manual-override', mdnsRecords: [] };
  }

  const activeWifi = devices.find((d) => d.isWireless && d.state === 'device');
  if (activeWifi) {
    const ip = activeWifi.serial.split(':')[0];
    const mdnsRecords = await discoverPicoViaMdns({ targetIp: ip, waitMs: 700 });
    return { ip, mac: saved.picoMac, source: 'active-wireless-adb', mdnsRecords };
  }

  // Broadcast mDNS discovery on LAN (`_picoxrss2._tcp.local` finds PICO headsets on ANY subnet!)
  const mdnsAll = await discoverPicoViaMdns({ targetIp: saved.picoIp, waitMs: 1100 });
  const picoMdns = mdnsAll.find((r) => r.services.length > 0);
  if (picoMdns?.ip) {
    return { ip: picoMdns.ip, mac: saved.picoMac, source: 'mdns-auto-discovery', mdnsRecords: mdnsAll };
  }

  const arp = await findPicoFromArp(saved.picoMac);
  if (arp?.ip) {
    return { ip: arp.ip, mac: arp.mac || saved.picoMac, source: arp.source, mdnsRecords: mdnsAll };
  }

  return { ip: saved.picoIp, mac: saved.picoMac, source: saved.picoIp ? 'cached-state' : 'not-discovered', mdnsRecords: mdnsAll };
}

export async function runWirelessDiagnostic({ fullPortScan = false, overrideIp = null } = {}) {
  const adbPath = resolveAdbBinary();
  const saved = loadSavedState();
  const pcInterfaces = getLocalIPv4Interfaces();
  const devices = adbPath ? await listAdbDevices() : [];

  const usbDevice = devices.find((d) => !d.isWireless && d.state === 'device') || null;
  const wifiDevice = devices.find((d) => d.isWireless && d.state === 'device') || null;
  const unauthorizedWifi = devices.find((d) => d.isWireless && d.state === 'unauthorized') || null;

  let os6Audit = saved.os6Audit;
  const activeSerial = wifiDevice?.serial || usbDevice?.serial;
  if (activeSerial) {
    const res = await inspectPicoOs6WifiSettings(activeSerial);
    if (res.ok) os6Audit = res.audit;
  }

  const ipInfo = await resolveHeadsetIp({
    overrideIp: overrideIp || os6Audit?.wlanIp || null,
    devices,
  });

  const targetIp = ipInfo.ip;
  const ping = targetIp ? await pingHost(targetIp) : { reachable: false, latencyMs: null };
  const openPorts = ping.reachable ? await scanPicoTcpPorts(targetIp, { fullScan: fullPortScan }) : [];
  const adbCandidatePorts = openPorts.filter((p) =>
    ['adb-tcp', 'adb-wireless-tls'].includes(p.protocol)
  );
  const telemetry = activeSerial ? await getHeadsetTelemetry(activeSerial) : null;

  if (targetIp && ping.reachable) {
    saveState({ picoIp: targetIp, ...(ipInfo.mac ? { picoMac: ipInfo.mac } : {}) });
  }

  return {
    timestamp: new Date().toISOString(),
    platform: process.platform,
    adbBinaryFound: Boolean(adbPath),
    adbBinaryPath: adbPath,
    pcInterfaces,
    picoIp: targetIp,
    picoMac: os6Audit?.wlanMac || ipInfo.mac || null,
    ipDiscoverySource: ipInfo.source,
    wifiReachable: ping.reachable,
    wifiPingMs: ping.latencyMs,
    adbDevices: devices,
    usbConnected: Boolean(usbDevice),
    wifiAdbConnected: Boolean(wifiDevice),
    wifiAdbSerial: wifiDevice?.serial || null,
    wifiAdbUnauthorized: Boolean(unauthorizedWifi),
    mdnsServices: [...new Set(ipInfo.mdnsRecords.flatMap((m) => m.services))],
    openPorts,
    adbCandidatePorts,
    os6Audit,
    telemetry,
  };
}

export async function bootstrapUsbToWifi({ port = 5555, waitAuthorizeSec = 25 } = {}) {
  const devices = await listAdbDevices();
  const usb = devices.find((d) => !d.isWireless && d.state === 'device');
  if (!usb) {
    const unauthUsb = devices.find((d) => !d.isWireless && d.state === 'unauthorized');
    return {
      ok: false,
      step: 'check-usb',
      message: unauthUsb
        ? 'USB headset detected but unauthorized — put on the headset, check "Always allow from this computer", and tap Allow.'
        : 'No USB-connected PICO headset found. Plug in a USB-C data cable for 5 seconds to initialize port 5555.',
    };
  }

  const auditRes = await inspectPicoOs6WifiSettings(usb.serial);
  const ip = auditRes.audit?.wlanIp;
  if (!ip) {
    return {
      ok: false,
      step: 'resolve-wlan-ip',
      message: 'Headset is connected over USB, but Wi-Fi (wlan0) has no IPv4 address. Connect the headset to Wi-Fi first.',
    };
  }

  await runAdb(['-s', usb.serial, 'tcpip', String(port)]);
  await sleep(3200);

  const target = `${ip}:${port}`;
  let lastOut = '';
  const deadline = Date.now() + waitAuthorizeSec * 1000;

  while (Date.now() < deadline) {
    const conn = await runAdb(['connect', target]);
    lastOut = `${conn.stdout} ${conn.stderr}`.trim();
    const list = await listAdbDevices();
    const match = list.find((d) => d.serial === target);
    if (match?.state === 'device') {
      saveState({ picoIp: ip, lastAdbPort: port });
      return {
        ok: true,
        serial: target,
        os6Audit: auditRes.audit,
        message: `Wireless ADB is LIVE on ${target}! Unplug the USB cable from your PC and plug the headset into your 30W wall charger.`,
      };
    }
    await sleep(2200);
  }

  return {
    ok: false,
    step: 'authorize-wifi',
    serial: target,
    lastOut,
    message: `Switched headset to port ${port}, but ${target} did not finish authorizing (${lastOut}). Put on the headset, tap Allow if prompted, unplug USB, and click Connect.`,
  };
}

export async function pairWirelessDevice(hostPort, pairingCode) {
  const res = await runAdb(['pair', hostPort, String(pairingCode).trim()], 20000);
  const combined = `${res.stdout} ${res.stderr}`.trim();
  return { ok: /Successfully paired/i.test(combined), output: combined };
}

export async function autoConnectWireless({ overrideIp = null } = {}) {
  const diag = await runWirelessDiagnostic({ fullPortScan: false, overrideIp });
  if (diag.wifiAdbConnected) {
    return { ok: true, serial: diag.wifiAdbSerial, message: `Wireless ADB active on ${diag.wifiAdbSerial}` };
  }
  if (!diag.picoIp || !diag.wifiReachable) {
    return {
      ok: false,
      message: diag.picoIp
        ? `Headset at ${diag.picoIp} is unreachable on Wi-Fi (sleeping or different network).`
        : 'No PICO headset discovered on Wi-Fi yet. Plug in USB once for 5s and click "USB -> Wi-Fi", or enter your headset IP manually.',
    };
  }

  const candidatePorts =
    diag.adbCandidatePorts.length > 0
      ? diag.adbCandidatePorts.map((c) => c.port)
      : [loadSavedState().lastAdbPort || 5555];

  for (const port of candidatePorts) {
    const target = `${diag.picoIp}:${port}`;
    await runAdb(['connect', target]);
    await sleep(1000);
    const list = await listAdbDevices();
    const match = list.find((d) => d.serial === target);
    if (match?.state === 'device') {
      saveState({ picoIp: diag.picoIp, lastAdbPort: port });
      return { ok: true, serial: target, message: `Connected wirelessly to ${target}!` };
    }
    if (match?.state === 'unauthorized') {
      return { ok: false, serial: target, state: 'unauthorized', message: `Put on headset and tap "Allow" to authorize ${target}.` };
    }
  }

  return {
    ok: false,
    picoIp: diag.picoIp,
    openPorts: diag.openPorts,
    message: `Headset ${diag.picoIp} is online (${diag.wifiPingMs}ms), but its wireless ADB port is closed (likely rebooted). Plug USB in for 5 seconds and run USB -> Wi-Fi.`,
  };
}

export async function getActiveWirelessOrUsbSerial() {
  const list = await listAdbDevices();
  const wifi = list.find((d) => d.isWireless && d.state === 'device');
  if (wifi) return wifi.serial;
  const usb = list.find((d) => !d.isWireless && d.state === 'device');
  return usb ? usb.serial : null;
}

export async function setupReversePort(port) {
  const serial = await getActiveWirelessOrUsbSerial();
  if (!serial) return { ok: false, error: 'No active headset connected.' };
  const p = Number(port);
  const res = await runAdb(['-s', serial, 'reverse', `tcp:${p}`, `tcp:${p}`]);
  return {
    ok: res.ok,
    serial,
    port: p,
    message: res.ok
      ? `Forwarded headset localhost:${p} -> PC localhost:${p} over ${serial} (WebXR http://localhost:${p} now works wirelessly!)`
      : res.stderr || res.stdout,
  };
}

export async function openUrlOnHeadset(url) {
  const serial = await getActiveWirelessOrUsbSerial();
  if (!serial) return { ok: false, error: 'No active headset connected.' };
  const res = await runAdb([
    '-s',
    serial,
    'shell',
    'am',
    'start',
    '-a',
    'android.intent.action.VIEW',
    '-d',
    url,
    'com.picoxr.browser',
  ]);
  return { ok: res.ok, serial, output: res.stdout || res.stderr };
}

export async function installApkWirelessly(apkPath) {
  const serial = await getActiveWirelessOrUsbSerial();
  if (!serial) return { ok: false, error: 'No active headset connected.' };
  if (!apkPath || !fs.existsSync(apkPath)) {
    return { ok: false, error: `APK file not found: ${apkPath}` };
  }
  const res = await runAdb(['-s', serial, 'install', '-r', '-g', apkPath], 120000);
  return { ok: res.ok && /Success/i.test(res.stdout), serial, output: `${res.stdout} ${res.stderr}`.trim() };
}

export async function fetchRecentLogcat(filterTag = '', lines = 80) {
  const serial = await getActiveWirelessOrUsbSerial();
  if (!serial) return { ok: false, error: 'No active headset connected.' };
  const args = ['-s', serial, 'logcat', '-d', '-t', String(lines)];
  if (filterTag.trim()) {
    args.push('-s', `${filterTag.trim()}:*`, 'AndroidRuntime:E');
  }
  const res = await runAdb(args, 10000);
  return { ok: res.ok, serial, logs: res.stdout || res.stderr };
}
