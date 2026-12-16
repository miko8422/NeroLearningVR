import dgram from 'node:dgram';
import net from 'node:net';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Cross-Platform Subnet, mDNS & Raw ADB (`CNXN` / `STLS`) Scanner for PICO Headsets
 * ---------------------------------------------------------------------------------
 * Works on ANY subnet (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) with zero hardcoded IPs:
 *   1. Multicast RFC-6762 mDNS (`224.0.0.251:5353`) for `_picoxrss2._tcp.local` & `_adb*`
 *      (bypasses Windows' broken `adb mdns services` `0.0.0` Bonjour stub!)
 *   2. ARP table lookup matching either the learned headset MAC or PICO vendor MAC OUIs
 *   3. High-speed parallel TCP port + ADB `CNXN` / `STLS` protocol handshake classifier
 */

export const PICO_VENDOR_MAC_PREFIXES = [
  '04:34:c3',
  '7c:d9:5c',
  'c0:e7:bf',
  '48:8a:d2',
  '90:7a:58',
];

export function normalizeMac(raw) {
  if (!raw) return null;
  const hex = raw.toLowerCase().replace(/[^0-9a-f]/g, '');
  if (hex.length !== 12) return null;
  return hex.match(/.{2}/g).join(':');
}

export function getLocalIPv4Interfaces() {
  const nets = os.networkInterfaces();
  const list = [];
  for (const [name, addrs] of Object.entries(nets)) {
    for (const addr of addrs || []) {
      if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
        list.push({ name, address: addr.address, netmask: addr.netmask });
      }
    }
  }
  return list;
}

function encodeDnsName(name) {
  const parts = name.split('.').filter(Boolean);
  const bufs = parts.map((p) => Buffer.from([p.length, ...Buffer.from(p)]));
  return Buffer.concat([...bufs, Buffer.from([0])]);
}

function buildMdnsQuery(serviceNames) {
  const hdr = Buffer.alloc(12);
  hdr.writeUInt16BE(0, 0);
  hdr.writeUInt16BE(0, 2);
  hdr.writeUInt16BE(serviceNames.length, 4);
  const questions = serviceNames.map((n) => {
    const qn = encodeDnsName(n);
    const qt = Buffer.alloc(4);
    qt.writeUInt16BE(255, 0); // ANY
    qt.writeUInt16BE(0x8001, 2); // Prefer unicast reply
    return Buffer.concat([qn, qt]);
  });
  return Buffer.concat([hdr, ...questions]);
}

function parseMdnsPacket(buf, fromIp) {
  const ascii = buf.toString('latin1').replace(/[^\x20-\x7e]/g, '.');
  const services = [];
  if (ascii.includes('_adb-tls-connect')) services.push('adb-tls-connect');
  if (ascii.includes('_adb-tls-pairing')) services.push('adb-tls-pairing');
  if (ascii.includes('_adb._tcp')) services.push('adb-tcp');
  if (ascii.includes('_picoxrss2')) services.push('pico-streaming-service');
  const isPicoOrAdb = services.length > 0 || /hmd_|picoxr|swan/i.test(ascii);
  return { ip: fromIp, isPicoOrAdb, services, ascii };
}

/**
 * Queries mDNS over all active local interfaces (and optional targetIp) to auto-discover
 * any PICO headset on the LAN even before its IP address is known.
 */
export async function discoverPicoViaMdns({ targetIp = null, waitMs = 1100 } = {}) {
  const ifaces = getLocalIPv4Interfaces();
  const bindAddrs = ifaces.length > 0 ? ifaces.map((i) => i.address) : ['0.0.0.0'];
  const query = buildMdnsQuery([
    '_picoxrss2._tcp.local',
    '_adb-tls-connect._tcp.local',
    '_adb-tls-pairing._tcp.local',
    '_adb._tcp.local',
    '_services._dns-sd._udp.local',
  ]);

  const results = [];
  await Promise.all(
    bindAddrs.map(
      (bindIp) =>
        new Promise((resolve) => {
          const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
          sock.on('message', (msg, rinfo) => {
            const parsed = parseMdnsPacket(msg, rinfo.address);
            if (parsed.isPicoOrAdb || (targetIp && rinfo.address === targetIp)) {
              results.push(parsed);
            }
          });
          sock.on('error', () => {
            try { sock.close(); } catch {}
            resolve();
          });
          sock.bind(0, bindIp, () => {
            try {
              sock.send(query, 5353, '224.0.0.251');
              if (targetIp) sock.send(query, 5353, targetIp);
            } catch {}
          });
          setTimeout(() => {
            try { sock.close(); } catch {}
            resolve();
          }, waitMs);
        })
    )
  );

  return results;
}

export async function findPicoFromArp(savedMac = null) {
  const normSaved = normalizeMac(savedMac);
  try {
    const { stdout } = await execFileAsync('arp', ['-a'], { timeout: 3000, windowsHide: true });
    const lines = stdout.split(/\r?\n/);
    let vendorMatch = null;

    for (const line of lines) {
      // Matches both Windows (`192.168.1.50   04-34-c3-xx-xx-xx`) and macOS/Linux (`(192.168.1.50) at 04:34:c3:xx:xx:xx`)
      const ipM = line.match(/(\d+\.\d+\.\d+\.\d+)/);
      const macM = line.match(/([0-9a-f]{1,2}[:-]){5}[0-9a-f]{1,2}/i);
      if (!ipM || !macM) continue;

      const ip = ipM[1];
      const mac = normalizeMac(
        macM[0]
          .split(/[:-]/)
          .map((b) => b.padStart(2, '0'))
          .join(':')
      );
      if (!mac || mac === 'ff:ff:ff:ff:ff:ff') continue;

      if (normSaved && mac === normSaved) {
        return { ip, mac, source: 'arp-saved-mac' };
      }
      if (!vendorMatch && PICO_VENDOR_MAC_PREFIXES.some((p) => mac.startsWith(p))) {
        vendorMatch = { ip, mac, source: 'arp-pico-oui' };
      }
    }
    if (vendorMatch) return vendorMatch;
  } catch {
    // Ignore ARP lookup failures
  }
  return null;
}

export async function pingHost(ip, timeoutMs = 900) {
  if (!ip) return { reachable: false, latencyMs: null };
  const isWin = process.platform === 'win32';
  const args = isWin
    ? ['-n', '1', '-w', String(timeoutMs), ip]
    : ['-c', '1', '-W', String(Math.max(1, Math.ceil(timeoutMs / 1000))), ip];

  try {
    const { stdout } = await execFileAsync('ping', args, {
      timeout: timeoutMs + 1200,
      windowsHide: true,
    });
    const match = stdout.match(/time[=<]\s*([\d.]+)\s*ms/i);
    const reachable = /ttl=/i.test(stdout);
    return { reachable, latencyMs: match ? Math.round(Number(match[1])) : reachable ? 1 : null };
  } catch {
    return { reachable: false, latencyMs: null };
  }
}

function buildAdbCnxnPacket() {
  const payload = Buffer.from('host::\0', 'ascii');
  const hdr = Buffer.alloc(24);
  hdr.write('CNXN', 0, 4, 'ascii');
  hdr.writeUInt32LE(0x01000001, 4);
  hdr.writeUInt32LE(1024 * 1024, 8);
  hdr.writeUInt32LE(payload.length, 12);
  let sum = 0;
  for (const b of payload) sum = (sum + b) >>> 0;
  hdr.writeUInt32LE(sum, 16);
  hdr.writeUInt32LE((0x4e584e43 ^ 0xffffffff) >>> 0, 20);
  return Buffer.concat([hdr, payload]);
}

export async function classifyOpenPort(host, port, timeoutMs = 750) {
  return new Promise((resolve) => {
    const s = new net.Socket();
    s.setTimeout(timeoutMs);
    let rx = Buffer.alloc(0);

    s.on('connect', () => s.write(buildAdbCnxnPacket()));
    s.on('data', (d) => {
      rx = Buffer.concat([rx, d]);
      if (rx.length >= 4) s.destroy();
    });

    const finish = () => {
      s.destroy();
      const head4 = rx.slice(0, 4).toString('ascii');
      const hex = rx.slice(0, 16).toString('hex');
      let protocol = 'other-tcp';
      if (head4 === 'CNXN' || head4 === 'AUTH') protocol = 'adb-tcp';
      else if (head4 === 'STLS') protocol = 'adb-wireless-tls';
      else if (hex.startsWith('1503')) protocol = port === 22611 ? 'pico-local-https' : 'tls-or-adb-pair';
      else if (port === 34941) protocol = 'pico-connect-streaming';
      resolve({ port, protocol, responseHead: head4.replace(/[^\x20-\x7e]/g, '.') });
    };

    s.on('timeout', finish);
    s.on('close', finish);
    s.on('error', finish);
    s.connect(port, host);
  });
}

export async function scanPicoTcpPorts(host, { fullScan = false } = {}) {
  const ports = [5555, 5556, 5557];
  const start = fullScan ? 1024 : 30000;
  const end = fullScan ? 65535 : 49999;
  for (let p = start; p <= end; p++) {
    if (p > 5557) ports.push(p);
  }

  const openPorts = [];
  let idx = 0;
  async function worker() {
    while (idx < ports.length) {
      const port = ports[idx++];
      await new Promise((resolve) => {
        const s = new net.Socket();
        s.setTimeout(150);
        s.once('connect', () => {
          openPorts.push(port);
          s.destroy();
          resolve();
        });
        s.once('timeout', () => { s.destroy(); resolve(); });
        s.once('error', () => { s.destroy(); resolve(); });
        s.connect(port, host);
      });
    }
  }

  await Promise.all(Array.from({ length: 450 }, () => worker()));
  openPorts.sort((a, b) => a - b);

  const classified = [];
  for (const port of openPorts) {
    classified.push(await classifyOpenPort(host, port));
  }
  return classified;
}
