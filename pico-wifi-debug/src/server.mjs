import http from 'node:http';
import {
  autoConnectWireless,
  bootstrapUsbToWifi,
  ensurePersistentAdbServer,
  fetchRecentLogcat,
  getActiveWirelessOrUsbSerial,
  installApkWirelessly,
  listAdbDevices,
  openUrlOnHeadset,
  pairWirelessDevice,
  runAdb,
  runWirelessDiagnostic,
  saveState,
  setupReversePort,
} from './adbManager.mjs';

const PORT = Number(process.env.PICO_WIFI_PORT || 8780);
let autoReconnectEnabled = true;

function sendJson(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(obj, null, 2));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const DASHBOARD_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PICO Wireless ADB & WebXR Dev Hub (:8780)</title>
  <style>
    :root { --bg:#070d19; --card:#0f172a; --border:rgba(56,189,248,0.28); --cyan:#38bdf8; --green:#10b981; --amber:#f59e0b; --rose:#f43f5e; }
    * { box-sizing:border-box; }
    body { background:var(--bg); color:#e2e8f0; font-family:'Segoe UI',system-ui,-apple-system,sans-serif; margin:0; padding:22px; }
    .wrap { max-width:1040px; margin:0 auto; display:flex; flex-direction:column; gap:15px; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:14px; padding:18px; }
    .grid2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:15px; }
    h1 { margin:0 0 6px; font-size:1.25rem; color:#f8fafc; }
    h2 { margin:0 0 10px; font-size:0.86rem; color:var(--cyan); text-transform:uppercase; letter-spacing:0.04em; }
    p.sub { margin:0 0 12px; font-size:0.82rem; color:#94a3b8; line-height:1.45; }
    .row { display:flex; gap:9px; flex-wrap:wrap; align-items:center; }
    button { cursor:pointer; background:#0284c7; color:#fff; border:1px solid #7dd3fc; border-radius:9px; padding:8px 13px; font-size:0.82rem; font-weight:600; transition:0.15s; }
    button:hover { filter:brightness(1.12); }
    button.sec { background:#1e293b; border-color:#475569; }
    button.danger { background:rgba(190,18,60,0.45); border-color:#fb7185; }
    input { background:#020617; color:#f8fafc; border:1px solid #334155; border-radius:8px; padding:8px 10px; font-size:0.82rem; }
    pre { background:#020617; border:1px solid #1e293b; padding:12px; border-radius:10px; overflow-x:auto; max-height:360px; font-size:0.78rem; color:#a7f3d0; margin:8px 0 0; }
    .pill { display:inline-block; padding:4px 11px; border-radius:999px; font-size:0.77rem; font-weight:700; margin-right:6px; }
    .ok { background:rgba(16,185,129,0.18); color:#34d399; border:1px solid var(--green); }
    .warn { background:rgba(245,158,11,0.18); color:#fbbf24; border:1px solid var(--amber); }
    .err { background:rgba(244,63,94,0.18); color:#fb7185; border:1px solid var(--rose); }
    .steps { font-size:0.81rem; color:#cbd5e1; line-height:1.55; margin:10px 0 0; padding-left:18px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>PICO Space Pro / PICO OS 6 — Wireless ADB &amp; 30W Charging Dev Hub</h1>
      <p class="sub">Keeps a persistent ADB server alive, bypasses Windows' broken <code>adb mdns 0.0.0</code> discovery via direct mDNS + ARP, and lets you develop wirelessly while plugged into a 30W+ wall charger.</p>
      <div id="headline" style="margin-bottom:13px;">Checking headset status...</div>
      <div class="row">
        <button onclick="api('/api/usb-to-wifi','POST')">🔌 1-Click USB → Wi-Fi (Port 5555)</button>
        <button onclick="api('/api/auto-connect','POST')">📡 Auto-Discover &amp; Connect</button>
        <button class="sec" onclick="refresh(false)">🔄 Refresh Status</button>
        <button class="sec" onclick="refresh(true)">🔍 Full 65k Port Scan</button>
        <button class="danger" onclick="api('/api/disconnect','POST')">✖ Disconnect Wi-Fi ADB</button>
      </div>
      <ol class="steps">
        <li><b>First-time setup per headset reboot:</b> Plug USB-C into PC for 5 seconds → click <b>1-Click USB → Wi-Fi</b> → unplug from PC &amp; plug into your <b>30W wall charger</b>!</li>
        <li><b>While charging on wall power:</b> Install APKs, read <code>logcat</code>, or forward WebXR <code>localhost</code> ports below completely wirelessly.</li>
      </ol>
    </div>

    <div class="grid2">
      <div class="card">
        <h2>🌐 Wireless WebXR Tunnel &amp; Browser Launcher</h2>
        <p class="sub">Tunnels <code>http://localhost:&lt;port&gt;</code> over Wi-Fi ADB so WebXR runs in a browser Secure Context without USB cables or SSL cert warnings.</p>
        <div class="row">
          <input id="revPort" value="5175" placeholder="Port (e.g. 5175)" style="width:115px;" />
          <button onclick="reverseAndOpen(false)">🔗 Forward Port</button>
          <button onclick="reverseAndOpen(true)">🥽 Forward &amp; Open in PICO</button>
        </div>
      </div>

      <div class="card">
        <h2>📦 Wireless APK Installer</h2>
        <p class="sub">Push and install any local <code>.apk</code> over Wi-Fi (<code>adb install -r -g</code>).</p>
        <div class="row">
          <input id="apkPath" placeholder="Absolute path to app-debug.apk" style="flex:1; min-width:180px;" />
          <button onclick="installApk()">🚀 Install APK</button>
        </div>
      </div>

      <div class="card">
        <h2>🎯 Manual Headset IP / Override</h2>
        <p class="sub">Auto-discovery finds PICO headsets via <code>_picoxrss2._tcp</code> mDNS &amp; ARP. Set manually if your router isolates multicast.</p>
        <div class="row">
          <input id="manualIp" placeholder="e.g. 192.168.1.120" style="width:180px;" />
          <button class="sec" onclick="connectIp()">Connect IP</button>
        </div>
      </div>

      <div class="card">
        <h2>🔐 Pairing Code (Android TLS Mode)</h2>
        <p class="sub">For firmware builds exposing a 6-digit Wireless Debugging pairing code.</p>
        <div class="row">
          <input id="pairHost" placeholder="IP:PairingPort" style="width:155px;" />
          <input id="pairCode" placeholder="6-digit code" style="width:105px;" />
          <button class="sec" onclick="doPair()">Pair</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="row" style="justify-content:space-between;">
        <h2 style="margin:0;">📟 Live Telemetry, Diagnostics &amp; Wireless Logcat</h2>
        <div class="row">
          <input id="logTag" placeholder="Optional Logcat Tag" style="width:165px; padding:5px 8px;" />
          <button class="sec" onclick="loadLogcat()">📜 Fetch Wireless Logcat</button>
        </div>
      </div>
      <pre id="out">Loading...</pre>
    </div>
  </div>

  <script>
    async function refresh(full) {
      document.getElementById('out').textContent = full ? 'Running full 1024-65535 TCP & mDNS scan...' : 'Checking headset status...';
      const r = await fetch('/api/status' + (full ? '?full=1' : ''));
      const d = await r.json();
      renderStatus(d);
    }
    async function api(path, method='POST', body={}) {
      document.getElementById('out').textContent = 'Running ' + path + '...';
      const r = await fetch(path, { method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
      const d = await r.json();
      document.getElementById('out').textContent = JSON.stringify(d, null, 2);
      setTimeout(() => refresh(false), 1800);
    }
    async function reverseAndOpen(alsoOpen) {
      const port = Number(document.getElementById('revPort').value.trim());
      await api('/api/reverse', 'POST', { port, alsoOpen });
    }
    async function installApk() {
      await api('/api/install-apk', 'POST', { apkPath: document.getElementById('apkPath').value.trim() });
    }
    async function connectIp() {
      const ip = document.getElementById('manualIp').value.trim();
      await api('/api/auto-connect', 'POST', { ip });
    }
    async function doPair() {
      await api('/api/pair', 'POST', {
        hostPort: document.getElementById('pairHost').value.trim(),
        code: document.getElementById('pairCode').value.trim(),
      });
    }
    async function loadLogcat() {
      const tag = document.getElementById('logTag').value.trim();
      const r = await fetch('/api/logcat?tag=' + encodeURIComponent(tag));
      const d = await r.json();
      document.getElementById('out').textContent = d.ok ? d.logs : JSON.stringify(d, null, 2);
    }
    function renderStatus(d) {
      if (!d.adbBinaryFound) {
        document.getElementById('headline').innerHTML = '<span class="pill err">ADB NOT FOUND — Install Android Platform-Tools or set ADB_PATH</span>';
        document.getElementById('out').textContent = JSON.stringify(d, null, 2);
        return;
      }
      let pills = '';
      if (d.wifiAdbConnected) {
        pills += '<span class="pill ok">✅ WI-FI ADB LIVE (' + d.wifiAdbSerial + ')</span>';
      } else if (d.usbConnected) {
        pills += '<span class="pill warn">🔌 USB CONNECTED — Click "1-Click USB → Wi-Fi"</span>';
      } else if (d.wifiReachable) {
        pills += '<span class="pill warn">📶 HEADSET ON WI-FI (' + d.picoIp + ', ' + d.wifiPingMs + 'ms) — ADB Port Closed</span>';
      } else {
        pills += '<span class="pill err">💤 HEADSET OFFLINE / SLEEPING</span>';
      }
      if (d.telemetry) {
        const t = d.telemetry;
        const pwrCls = t.acChargerPowered ? 'ok' : t.usbPowered ? 'warn' : 'sec';
        const pwrTxt = t.acChargerPowered
          ? '⚡ 30W Wall Charger Active'
          : t.usbPowered
            ? '⚠️ Weak PC USB Power (Unplug & use 30W charger!)'
            : '🔋 Running on Battery';
        pills += '<span class="pill ' + (t.acChargerPowered ? 'ok' : 'warn') + '">Battery ' + t.batteryPercent + '% · ' + pwrTxt + '</span>';
      }
      if (d.picoIp && !document.getElementById('manualIp').value) {
        document.getElementById('manualIp').value = d.picoIp;
      }
      document.getElementById('headline').innerHTML = pills;
      document.getElementById('out').textContent = JSON.stringify(d, null, 2);
    }
    refresh(false);
  </script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(DASHBOARD_HTML);
    return;
  }

  try {
    if (req.method === 'GET' && url.pathname === '/api/status') {
      const full = url.searchParams.get('full') === '1';
      const overrideIp = url.searchParams.get('ip') || null;
      const diag = await runWirelessDiagnostic({ fullPortScan: full, overrideIp });
      return sendJson(res, 200, diag);
    }

    if (req.method === 'POST' && url.pathname === '/api/usb-to-wifi') {
      const body = await readJson(req);
      autoReconnectEnabled = true;
      return sendJson(res, 200, await bootstrapUsbToWifi({ port: Number(body.port || 5555) }));
    }

    if (req.method === 'POST' && url.pathname === '/api/auto-connect') {
      const body = await readJson(req);
      autoReconnectEnabled = true;
      if (body.ip) saveState({ picoIp: body.ip });
      return sendJson(res, 200, await autoConnectWireless({ overrideIp: body.ip || null }));
    }

    if (req.method === 'POST' && url.pathname === '/api/disconnect') {
      autoReconnectEnabled = false;
      const out = await runAdb(['disconnect']);
      return sendJson(res, 200, { ok: out.ok, autoReconnectEnabled, output: out.stdout || out.stderr });
    }

    if (req.method === 'POST' && url.pathname === '/api/pair') {
      const body = await readJson(req);
      const pairRes = await pairWirelessDevice(body.hostPort, body.code);
      const connRes = pairRes.ok ? await autoConnectWireless() : null;
      return sendJson(res, 200, { pairRes, connRes });
    }

    if (req.method === 'POST' && url.pathname === '/api/reverse') {
      const body = await readJson(req);
      const rev = await setupReversePort(body.port);
      let browser = null;
      if (rev.ok && body.alsoOpen) {
        browser = await openUrlOnHeadset(`http://localhost:${Number(body.port)}/`);
      }
      return sendJson(res, 200, { reverse: rev, browser });
    }

    if (req.method === 'POST' && url.pathname === '/api/install-apk') {
      const body = await readJson(req);
      return sendJson(res, 200, await installApkWirelessly(body.apkPath));
    }

    if (req.method === 'GET' && url.pathname === '/api/logcat') {
      const tag = url.searchParams.get('tag') || '';
      return sendJson(res, 200, await fetchRecentLogcat(tag, 100));
    }

    if (req.method === 'POST' && url.pathname === '/api/open-dev-settings') {
      const serial = await getActiveWirelessOrUsbSerial();
      if (!serial) return sendJson(res, 400, { ok: false, error: 'No active ADB connection.' });
      return sendJson(
        res,
        200,
        await runAdb(['-s', serial, 'shell', 'am', 'start', '-a', 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS'])
      );
    }

    sendJson(res, 404, { ok: false, error: 'Endpoint not found' });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err.message });
  }
});

async function startWatchdog() {
  await ensurePersistentAdbServer();
  setInterval(async () => {
    if (!autoReconnectEnabled) return;
    try {
      const devs = await listAdbDevices();
      const hasWifi = devs.some((d) => d.isWireless && d.state === 'device');
      if (!hasWifi) {
        await autoConnectWireless();
      }
    } catch {}
  }, 15000);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[pico-wifi-debug] Wireless ADB & Dev Hub running at http://localhost:${PORT}`);
  startWatchdog();
});
