// Builds release/Fuel-Setup-<version>.exe and release/latest.json (used by Fuel's updater).
// Works on Windows (GitHub Actions) and on Linux.
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const ver = pkg.version;
const notes = process.env.RELEASE_NOTES || '';

fs.rmSync('release', { recursive: true, force: true });
run('npx vite build');
run('npx electron-builder --win dir --x64');
run('node scripts/set-icon.mjs release/win-unpacked/Fuel.exe');

function findMakensis() {
  const cands = [];
  if (process.platform === 'win32') {
    cands.push('C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe');
  } else {
    const cache = path.join(os.homedir(), '.cache', 'electron-builder');
    if (fs.existsSync(cache)) for (const d of fs.readdirSync(cache).filter(d => d.startsWith('nsis-3'))) {
      const inner = path.join(cache, d);
      for (const e of fs.readdirSync(inner)) { const p = path.join(inner, e, 'linux', 'makensis'); if (fs.existsSync(p)) cands.push(p); }
    }
  }
  return cands.find(p => fs.existsSync(p));
}
const makensis = findMakensis();
if (!makensis) throw new Error('makensis not found (install NSIS)');
const env = { ...process.env };
if (process.platform !== 'win32') env.NSISDIR = path.dirname(path.dirname(makensis));
run(`"${makensis}" -V2 -DVERSION=${ver} fuel.nsi`, { cwd: 'installer', env });

const file = `Fuel-Setup-${ver}.exe`;
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(path.join('release', file))).digest('hex');
fs.writeFileSync('release/latest.json', JSON.stringify({ version: ver, file, sha256, notes }, null, 2));
console.log(`Built release/${file} sha256=${sha256}`);
