import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * Cross-Platform `adb` Binary Auto-Resolver (Windows / macOS / Linux)
 * -------------------------------------------------------------------
 * Locates `adb` automatically without requiring hardcoded user paths:
 *   1. `ADB_PATH` environment variable
 *   2. `ANDROID_HOME` / `ANDROID_SDK_ROOT`
 *   3. System `PATH` (`where.exe adb` / `which adb`)
 *   4. Standard Android Studio, Platform-Tools, Homebrew, and PICO Developer Center locations
 */

let cachedAdbPath = null;

export function resolveAdbBinary() {
  if (cachedAdbPath && fs.existsSync(cachedAdbPath)) return cachedAdbPath;

  const isWin = process.platform === 'win32';
  const exe = isWin ? 'adb.exe' : 'adb';
  const home = os.homedir();
  const candidates = [];

  if (process.env.ADB_PATH) {
    candidates.push(process.env.ADB_PATH);
  }
  for (const sdkEnv of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT]) {
    if (sdkEnv) {
      candidates.push(path.join(sdkEnv, 'platform-tools', exe));
    }
  }

  // Check system PATH
  try {
    const cmd = isWin ? 'where.exe' : 'which';
    const out = execFileSync(cmd, ['adb'], { encoding: 'utf8', timeout: 2500, windowsHide: true });
    const first = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) {
      cachedAdbPath = first;
      return first;
    }
  } catch {
    // Not on PATH; continue checking common SDK directories
  }

  if (isWin) {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    candidates.push(
      path.join(localAppData, 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
      path.join(localAppData, 'Programs', 'android', 'platform-tools', 'adb.exe'),
      path.join(progFiles, 'PICO Developer Center', 'resources', 'tools', 'adb.exe'),
      'C:\\Android\\platform-tools\\adb.exe'
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      path.join(home, 'Library', 'Android', 'sdk', 'platform-tools', 'adb'),
      '/opt/homebrew/bin/adb',
      '/usr/local/bin/adb'
    );
  } else {
    candidates.push(
      path.join(home, 'Android', 'Sdk', 'platform-tools', 'adb'),
      '/usr/bin/adb',
      '/usr/local/bin/adb',
      '/usr/lib/android-sdk/platform-tools/adb'
    );
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      cachedAdbPath = candidate;
      return candidate;
    }
  }

  return null;
}
