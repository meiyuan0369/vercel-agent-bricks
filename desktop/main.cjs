const { app, BrowserWindow, Menu, Tray, nativeImage, shell, dialog } = require('electron');
const { spawn, execFileSync } = require('node:child_process');
const { createServer } = require('node:net');
const { readFileSync, mkdirSync, createWriteStream, existsSync } = require('node:fs');
const path = require('node:path');

let window, tray, backend, quitting = false;
let project, log;
app.setName('本机助手');
// Avoid writing Electron's browser profile into the install directory.
app.setPath('userData', path.join(app.getPath('appData'), 'LocalAgentDesktop'));
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { window?.show(); window?.focus(); });
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => {
    quitting = true;
    if (backend?.pid && backend.exitCode === null) {
      // Terminate only the process tree this app created, including its MCP child.
      try { execFileSync('taskkill.exe', ['/PID', String(backend.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch {}
    }
    log?.end();
  });
  app.whenReady().then(start).catch(error => {
    if (process.env.DESKTOP_SMOKE === '1') console.error(error.message);
    else dialog.showErrorBox('本机助手启动失败', `${error.message}\n请检查项目目录、Node.js 和 data/desktop.log。`);
    app.quit();
  });
}

async function start() {
  const config = app.isPackaged ? JSON.parse(readFileSync(path.join(__dirname, 'workspace.local.json'), 'utf8')) : {
    project: process.env.DESKTOP_WORKSPACE || path.resolve(__dirname, '..'),
    node: process.env.DESKTOP_NODE || 'node.exe',
  };
  project = config.project;
  const production = app.isPackaged || (process.env.DESKTOP_DEV !== '1' && existsSync(path.join(project, '.next-desktop', 'BUILD_ID')));
  mkdirSync(path.join(project, 'data'), { recursive: true });
  log = createWriteStream(path.join(project, 'data', 'desktop.log'), { flags: 'a' });
  log.write(`\n${new Date().toISOString()} desktop start (${production ? 'production' : 'development'})\n`);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const environment = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', DESKTOP_RUNTIME: '1', WORKFLOW_LOCAL_BASE_URL: origin };
  delete environment.ELECTRON_RUN_AS_NODE;
  backend = spawn(config.node, [path.join(project, 'node_modules', 'next', 'dist', 'bin', 'next'),
    production ? 'start' : 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: project, env: environment, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  backend.stdout.pipe(log, { end: false });
  backend.stderr.pipe(log, { end: false });
  backend.on('error', error => { log.write(`backend error: ${error.message}\n`); });
  backend.on('exit', (code) => {
    if (!quitting) {
      if (process.env.DESKTOP_SMOKE === '1') console.error(`Backend exited: ${code}`);
      else dialog.showErrorBox('助手后台已停止', `退出码 ${code}。请查看 ${path.join(project, 'data', 'desktop.log')}，退出助手后重新启动。`);
      app.quit();
    }
  });
  window = new BrowserWindow({
    width: 1280, height: 860, minWidth: 800, minHeight: 600, show: false,
    title: '本机助手', backgroundColor: '#f8faf8',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== origin) { event.preventDefault(); if (/^https?:\/\//.test(url)) void shell.openExternal(url); }
  });
  window.on('close', event => { if (!quitting) { event.preventDefault(); window.hide(); } });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '助手', submenu: [
      { label: '打开数据目录', click: () => { void shell.openPath(path.join(project, 'data')); } },
      { label: '退出助手并停止后台', click: () => app.quit() },
    ] },
    { label: '编辑', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: '查看', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
  ]));
  const pixels = Buffer.alloc(16 * 16 * 4);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const offset = (y * 16 + x) * 4;
    const mark = (x >= 4 && x <= 6 && y >= 4 && y <= 11) || (y >= 9 && y <= 11 && x >= 4 && x <= 11);
    pixels.set(mark ? [245, 250, 245, 255] : [79, 110, 64, 255], offset);
  }
  tray = new Tray(nativeImage.createFromBitmap(pixels, { width: 16, height: 16 }));
  tray.setToolTip('本机助手：关闭窗口后仍在托盘运行');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开助手', click: () => { window.show(); window.focus(); } },
    { label: '打开日志目录', click: () => { void shell.openPath(path.join(project, 'data')); } },
    { type: 'separator' }, { label: '退出并停止后台', click: () => app.quit() },
  ]));
  tray.on('double-click', () => { window.show(); window.focus(); });
  await waitForServer(origin);
  await window.loadURL(origin);
  window.show();
  // Local smoke mode checks Electron rendering, file persistence and lifecycle
  // without sending model requests or executing Windows tools.
  if (process.env.DESKTOP_SMOKE === '1') {
    const result = await window.webContents.executeJavaScript(`(async () => {
      const response = await fetch('/api/history');
      const history = await response.json();
      return { title: document.title, historyStatus: response.status, sessions: history.sessions.length,
        text: document.body.innerText.slice(0, 300), nodeExposed: typeof window.require !== 'undefined' };
    })()`);
    log.write(`SMOKE ${JSON.stringify(result)}\n`);
    if (result.historyStatus !== 200 || result.nodeExposed) throw new Error('桌面自检失败');
    app.quit();
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)); });
  });
}
async function waitForServer(origin) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (backend.exitCode !== null) throw new Error('网页后台提前退出');
    try { const response = await fetch(origin, { signal: AbortSignal.timeout(3000) }); if (response.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  throw new Error('等待网页后台启动超时，请查看 desktop.log');
}
