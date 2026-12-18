const { app, BrowserWindow, ipcMain, dialog, shell, Menu, Tray, Notification, nativeImage, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const UPDATE_REPO = 'turnthelighton999-droid/fuel';

app.commandLine.appendSwitch('lang', 'en-GB');
app.setAppUserModelId('app.fuel.tracker'); // needed for Windows notifications
if (!app.requestSingleInstanceLock()) { app.quit(); }
protocol.registerSchemesAsPrivileged([{ scheme: 'fuelphoto', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const dataDir = () => path.join(app.getPath('userData'), 'data');
const dataFile = () => path.join(dataDir(), 'fuel-data.json');
const backupDir = () => path.join(dataDir(), 'backups');
const photoDir = () => path.join(app.getPath('userData'), 'photos');
const windowFile = () => path.join(app.getPath('userData'), 'window.json');
const prefsFile = () => path.join(app.getPath('userData'), 'shell-prefs.json');
const iconPath = () => path.join(__dirname, '..', 'build', 'icon.png');

function ensureDirs() { for (const d of [dataDir(), backupDir(), photoDir()]) fs.mkdirSync(d, { recursive: true }); }
function atomicWrite(file, text) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function latestBackup() {
  try {
    const files = fs.readdirSync(backupDir()).filter(f => f.endsWith('.json')).sort().reverse();
    for (const f of files) { const d = readJson(path.join(backupDir(), f)); if (d) return d; }
  } catch {}
  return null;
}
function rotateBackups(dir, keep = 30) {
  const files = fs.readdirSync(dir).filter(f => /^fuel-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  while (files.length > keep) fs.unlinkSync(path.join(dir, files.shift()));
}
function dailyBackup(extraFolder) {
  try {
    if (!fs.existsSync(dataFile())) return;
    const stamp = new Date().toISOString().slice(0, 10);
    for (const dir of [backupDir(), extraFolder].filter(Boolean)) {
      fs.mkdirSync(dir, { recursive: true });
      const target = path.join(dir, `fuel-${stamp}.json`);
      if (!fs.existsSync(target) || dir === extraFolder) fs.copyFileSync(dataFile(), target);
      rotateBackups(dir);
    }
  } catch (e) { console.error('backup failed', e); }
}

// ---------- Shell preferences mirrored from the app's settings ----------
let shellPrefs = Object.assign({ tray: true, openAtLogin: false, backupFolder: null, reminders: [] }, readJson(prefsFile()) || {});
let quitting = false;

let win, tray;
function createWindow(hidden) {
  const saved = readJson(windowFile()) || {};
  win = new BrowserWindow({
    width: saved.width || 1360, height: saved.height || 880, x: saved.x, y: saved.y,
    minWidth: 980, minHeight: 640, show: false, backgroundColor: '#F4F5F2',
    title: 'Fuel', autoHideMenuBar: true, icon: iconPath(),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  if (saved.maximized) win.maximize();
  win.once('ready-to-show', () => { if (!hidden) win.show(); });
  const saveBounds = () => { try { atomicWrite(windowFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })); } catch {} };
  win.on('close', e => {
    saveBounds();
    if (!quitting && shellPrefs.tray && tray) { e.preventDefault(); win.hide(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://') && !url.startsWith('http://localhost')) e.preventDefault(); });
  if (process.env.FUEL_DEV_URL) win.loadURL(process.env.FUEL_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
function showWindow(screen) {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (screen) win.webContents.send('nav', screen);
}
function quitApp() { quitting = true; app.quit(); }

function buildTray() {
  if (!shellPrefs.tray) { if (tray) { tray.destroy(); tray = null; } return; }
  if (!tray) {
    const img = nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('Fuel');
    tray.on('click', () => showWindow());
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Fuel', click: () => showWindow('today') },
    { label: 'Log food…', click: () => showWindow('food') },
    { label: 'Start a workout…', click: () => showWindow('workouts') },
    { label: 'Add 250 ml water', click: () => win && win.webContents.send('water', 250) },
    { type: 'separator' },
    { label: 'Quit Fuel', click: quitApp }
  ]));
}

function applyLogin() {
  try { app.setLoginItemSettings({ openAtLogin: !!shellPrefs.openAtLogin, args: ['--hidden'] }); } catch {}
}

// ---------- Reminders: checked every 20 s while Fuel runs (also in the tray) ----------
const fired = new Set();
setInterval(() => {
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const day = now.toISOString().slice(0, 10);
  for (const r of shellPrefs.reminders || []) {
    if (!r.on || r.time !== hhmm) continue;
    const key = `${day}-${r.id}`; if (fired.has(key)) continue; fired.add(key);
    if (Notification.isSupported()) {
      const n = new Notification({ title: 'Fuel', body: r.label, icon: iconPath() });
      n.on('click', () => showWindow(r.screen || 'today')); n.show();
    }
  }
}, 20000);

// ---------- IPC: data ----------
ipcMain.handle('data:load', () => {
  ensureDirs();
  const main = readJson(dataFile());
  if (main) return { data: main, recovered: false };
  if (fs.existsSync(dataFile())) {
    try { fs.copyFileSync(dataFile(), dataFile() + `.corrupt-${Date.now()}`); } catch {}
    return { data: latestBackup(), recovered: true };
  }
  return { data: null, recovered: false };
});
ipcMain.handle('data:save', (_e, text) => {
  ensureDirs();
  if (typeof text !== 'string' || text.length < 2) throw new Error('Refusing to save empty data');
  JSON.parse(text);
  atomicWrite(dataFile(), text);
  return true;
});
ipcMain.on('data:saveSync', (e, text) => {
  try { ensureDirs(); JSON.parse(text); atomicWrite(dataFile(), text); e.returnValue = true; } catch { e.returnValue = false; }
});
ipcMain.handle('data:export', async (_e, { text, name, ext }) => {
  const res = await dialog.showSaveDialog(win, { defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (res.canceled || !res.filePath) return false;
  fs.writeFileSync(res.filePath, text, 'utf8');
  return true;
});
ipcMain.handle('data:import', async () => {
  const res = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Fuel backup', extensions: ['json'] }] });
  if (res.canceled || !res.filePaths[0]) return null;
  return fs.readFileSync(res.filePaths[0], 'utf8');
});
ipcMain.handle('data:openFolder', () => { ensureDirs(); return shell.openPath(dataDir()); });
ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataPath: dataFile(), oneDrive: process.env.OneDrive || process.env.OneDriveConsumer || null }));

// ---------- IPC: shell preferences ----------
ipcMain.handle('shell:prefs', (_e, p) => {
  const prev = shellPrefs;
  shellPrefs = { tray: !!p.tray, openAtLogin: !!p.openAtLogin, backupFolder: p.backupFolder || null, reminders: Array.isArray(p.reminders) ? p.reminders : [] };
  try { atomicWrite(prefsFile(), JSON.stringify(shellPrefs)); } catch {}
  buildTray();
  if (prev.openAtLogin !== shellPrefs.openAtLogin) applyLogin();
  if (shellPrefs.backupFolder && shellPrefs.backupFolder !== prev.backupFolder) dailyBackup(shellPrefs.backupFolder);
  return true;
});
ipcMain.handle('shell:pickFolder', async (_e, suggested) => {
  const res = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: suggested || undefined, title: 'Choose a backup folder' });
  if (res.canceled || !res.filePaths[0]) return null;
  return res.filePaths[0];
});
ipcMain.handle('shell:backupNow', () => { if (!shellPrefs.backupFolder) return false; dailyBackup(shellPrefs.backupFolder); return true; });
ipcMain.handle('shell:testNotification', (_e, body) => { if (Notification.isSupported()) new Notification({ title: 'Fuel', body, icon: iconPath() }).show(); return Notification.isSupported(); });

// ---------- IPC: progress photos (kept in userData/photos, served via fuelphoto://) ----------
const safeName = n => typeof n === 'string' && /^[a-z0-9-]+\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(n);
ipcMain.handle('photos:add', async () => {
  const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Photos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }] });
  if (res.canceled) return [];
  ensureDirs();
  return res.filePaths.slice(0, 30).map(src => {
    const ext = path.extname(src).toLowerCase().replace('.jpeg', '.jpg') || '.jpg';
    const file = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    fs.copyFileSync(src, path.join(photoDir(), file));
    let date = null; try { date = fs.statSync(src).mtime.toISOString().slice(0, 10); } catch {}
    return { file, date };
  });
});
ipcMain.handle('photos:delete', (_e, file) => { if (safeName(file)) { try { fs.unlinkSync(path.join(photoDir(), file)); } catch {} } return true; });

// ---------- Updates from GitHub Releases ----------
// Each release carries Fuel-Setup-X.Y.Z.exe and latest.json ({ version, file, sha256, notes }).
const cmpVer = (a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); } return 0; };
let pending = null; // { version, notes, url, sha256, file }
async function checkForUpdate() {
  const r = await net.fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, { headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'Fuel-app' } });
  if (r.status === 404) return { available: false, current: app.getVersion() };
  if (!r.ok) throw new Error('GitHub answered ' + r.status);
  const rel = await r.json();
  const manifestAsset = (rel.assets || []).find(a => a.name === 'latest.json');
  if (!manifestAsset) return { available: false, current: app.getVersion() };
  const m = await (await net.fetch(manifestAsset.browser_download_url, { headers: { 'User-Agent': 'Fuel-app' } })).json();
  const exe = (rel.assets || []).find(a => a.name === m.file);
  if (!exe || !/^[0-9a-f]{64}$/.test(m.sha256 || '') || !/^\d+\.\d+\.\d+$/.test(m.version || '')) throw new Error('This release is missing its installer');
  if (cmpVer(m.version, app.getVersion()) <= 0) return { available: false, current: app.getVersion() };
  pending = { version: m.version, notes: m.notes || rel.body || '', url: exe.browser_download_url, sha256: m.sha256, file: m.file, size: exe.size };
  return { available: true, current: app.getVersion(), version: m.version, notes: pending.notes, size: exe.size };
}
ipcMain.handle('update:check', async () => {
  try { return await checkForUpdate(); } catch (e) { return { error: String(e && e.message || e), current: app.getVersion() }; }
});
ipcMain.handle('update:install', async (e) => {
  if (!pending) return { error: 'No update to install' };
  const send = p => { try { e.sender.send('update:progress', p); } catch {} };
  try {
    const dest = path.join(app.getPath('temp'), pending.file);
    const r = await net.fetch(pending.url, { headers: { 'User-Agent': 'Fuel-app' } });
    if (!r.ok || !r.body) throw new Error('Download failed (' + r.status + ')');
    const total = Number(r.headers.get('content-length')) || pending.size || 0;
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(dest);
    let got = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      hash.update(value); got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      if (total) send(Math.round(got / total * 100));
    }
    await new Promise((res, rej) => out.end(err => err ? rej(err) : res()));
    if (hash.digest('hex') !== pending.sha256) { try { fs.unlinkSync(dest); } catch {} throw new Error('The download was corrupted, so it was not installed. Please try again.'); }
    // Save is flushed by the window's beforeunload; then run the installer silently. It reopens Fuel when done.
    send(100);
    if (process.platform !== 'win32') return { ok: true, test: true }; // only Windows installers can run
    setTimeout(() => {
      const child = spawn(dest, ['/S', '--updated'], { detached: true, stdio: 'ignore' });
      child.on('error', () => {});
      child.unref();
      quitApp();
    }, 400);
    return { ok: true };
  } catch (err) { return { error: String(err && err.message || err) }; }
});

app.whenReady().then(() => {
  protocol.handle('fuelphoto', req => {
    const name = decodeURIComponent(new URL(req.url).pathname.replace(/^\//, ''));
    if (!safeName(name)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(path.join(photoDir(), name)).toString());
  });
  ensureDirs();
  dailyBackup(shellPrefs.backupFolder);
  setInterval(() => dailyBackup(shellPrefs.backupFolder), 6 * 3600 * 1000);
  Menu.setApplicationMenu(null);
  createWindow(process.argv.includes('--hidden'));
  buildTray();
});
app.on('second-instance', () => showWindow());
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (!tray || quitting) app.quit(); });
