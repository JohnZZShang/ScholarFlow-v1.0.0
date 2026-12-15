'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const http = require('node:http');

const APP_ROOT = path.resolve(__dirname, '..');
const isPackaged = app.isPackaged;
const isMac = process.platform === 'darwin';

app.setName('ScholarFlow');

let serverProcess = null;
let serverPort = 0;
let mainWindow = null;
let quitting = false;
let logFile = '';
let lastError = '';

function resolveNode() {
  if (!isPackaged) return process.platform === 'win32' ? 'node.exe' : 'node';
  return path.join(process.resourcesPath, 'runtime', process.platform === 'win32' ? 'node.exe' : 'node');
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function checkHealth(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 900 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function startServer() {
  const dataDir = app.getPath('userData');
  fs.mkdirSync(dataDir, { recursive: true });
  logFile = path.join(dataDir, 'server.log');

  const nodeExe = resolveNode();
  if (!fs.existsSync(nodeExe) && isPackaged) {
    throw new Error(`安装包缺少内置运行环境：${nodeExe}`);
  }
  if (process.platform !== 'win32' && fs.existsSync(nodeExe)) {
    try {
      fs.chmodSync(nodeExe, 0o755);
    } catch {
      /* ignore */
    }
  }

  const entry = isPackaged
    ? path.join(process.resourcesPath, 'server', 'index.js')
    : path.join(APP_ROOT, 'server', 'index.js');
  if (!fs.existsSync(entry)) throw new Error(`找不到后端入口：${entry}`);

  const port = await findFreePort();
  const log = fs.createWriteStream(logFile, { flags: 'a' });
  log.write(`\n=== ${new Date().toISOString()} starting on ${port} ===\n`);

  serverProcess = spawn(nodeExe, [entry], {
    cwd: isPackaged ? process.resourcesPath : APP_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      SCHOLARFLOW_DESKTOP: '1',
      SCHOLARFLOW_DATA_DIR: dataDir,
      NODE_NO_WARNINGS: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  serverProcess.stdout.pipe(log);
  serverProcess.stderr.pipe(log);
  serverProcess.on('error', (err) => {
    lastError = err.message;
    log.write(`\n[spawn error] ${err.message}\n`);
  });
  serverProcess.on('exit', (code) => {
    log.write(`\n=== server exited with code ${code} ===\n`);
    serverProcess = null;
    if (!quitting && code !== 0) {
      lastError = `后端进程已退出（code ${code}）`;
    }
  });

  for (let i = 0; i < 160; i += 1) {
    if (await checkHealth(port)) {
      serverPort = port;
      return port;
    }
    if (!serverProcess && lastError) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(lastError || '后端启动超时，请查看日志排查');
}

function stopServer() {
  if (!serverProcess) return;
  const child = serverProcess;
  serverProcess = null;
  try {
    child.kill();
  } catch {
    /* ignore */
  }
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    backgroundColor: '#f5f8fd',
    title: 'ScholarFlow',
    autoHideMenuBar: !isMac,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  const appOrigin = `http://127.0.0.1:${port}`;
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(appOrigin)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  const loading = `<!doctype html><html><head><meta charset="utf-8"><title>ScholarFlow</title>
    <style>
      html,body{height:100%;margin:0;background:#f5f8fd;color:#1f2937;
        font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
      .wrap{height:100%;display:grid;place-items:center;text-align:center}
      .mark{width:56px;height:56px;border-radius:14px;background:#2f6feb;color:#fff;
        display:grid;place-items:center;font-weight:700;letter-spacing:.06em;margin:0 auto 16px;font-size:20px}
      h1{font-size:17px;margin:0 0 6px;font-weight:600}
      p{font-size:12.5px;color:#6b7280;margin:0}
    </style></head><body><div class="wrap"><div>
      <div class="mark">SF</div><h1>正在启动 ScholarFlow</h1>
      <p>首次启动需要准备本地数据库，请稍候…</p>
    </div></div></body></html>`;

  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(loading)}`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  return appOrigin;
}

function buildMenu() {
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      label: '帮助',
      submenu: [
        {
          label: '打开数据目录',
          click: () => shell.openPath(app.getPath('userData')),
        },
        {
          label: '打开服务日志',
          click: () => shell.openPath(logFile || app.getPath('userData')),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpc() {
  ipcMain.handle('sf:select-folder', async (event, options = {}) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const config = {
      title: typeof options.title === 'string' && options.title ? options.title : '选择文件夹',
      defaultPath: typeof options.defaultPath === 'string' && options.defaultPath ? options.defaultPath : app.getPath('documents'),
      buttonLabel: '使用此文件夹',
      properties: ['openDirectory', 'createDirectory'],
    };
    const result = win ? await dialog.showOpenDialog(win, config) : await dialog.showOpenDialog(config);
    return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
  });

  ipcMain.handle('sf:open-path', async (event, target) => {
    if (typeof target !== 'string' || !target.trim()) return { ok: false, error: '路径为空' };
    const err = await shell.openPath(target);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('sf:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    dataDir: app.getPath('userData'),
  }));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    registerIpc();
    buildMenu();

    /** @type {string | null} */
    let appOrigin = null;
    try {
      const port = await startServer();
      appOrigin = createWindow(port);
      await mainWindow.loadURL(appOrigin);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      dialog.showErrorBox(
        'ScholarFlow 启动失败',
        `${message}\n\n数据与日志目录：${app.getPath('userData')}\n请把该目录下的 server.log 发给维护者。`,
      );
      quitting = true;
      stopServer();
      app.quit();
    }

    app.on('activate', () => {
      if (!mainWindow && appOrigin) {
        createWindow(serverPort);
        mainWindow.loadURL(appOrigin);
      }
    });
  });

  app.on('window-all-closed', () => {
    if (!isMac) app.quit();
  });

  app.on('before-quit', () => {
    quitting = true;
    stopServer();
  });
}
