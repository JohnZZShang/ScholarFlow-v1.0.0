'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const http = require('node:http');
const { windowsScript, macScript } = require('./lib/uninstall-scripts.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const isPackaged = app.isPackaged;
const isMac = process.platform === 'darwin';

app.setName('ScholarFlow');

function logCrash(kind, error) {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(
      path.join(dir, 'crash.log'),
      `\n[${new Date().toISOString()}] ${kind}\n${error?.stack || error}\n`,
    );
  } catch {
    /* ignore logging failures */
  }
}

process.on('uncaughtException', (error) => {
  logCrash('uncaughtException', error);
  try {
    dialog.showErrorBox(
      'ScholarFlow 发生错误',
      `${error?.message || error}\n\n崩溃详情已写入数据目录的 crash.log。`,
    );
  } catch {
    /* ignore dialog failures */
  }
});

process.on('unhandledRejection', (error) => {
  logCrash('unhandledRejection', error);
});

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
  log.on('error', (error) => logCrash('server-log', error));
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

/**
 * Run a detached helper after Electron exits, because an app cannot delete its
 * own bundle / install directory while it is still running.
 */
function scheduleUninstall(deleteData) {
  const dataDir = app.getPath('userData');
  const pid = process.pid;
  const tempDir = app.getPath('temp');
  const stamp = Date.now();

  if (process.platform === 'win32') {
    const installDir = path.dirname(app.getPath('exe'));
    let uninstaller = path.join(installDir, 'Uninstall ScholarFlow.exe');
    try {
      const found = fs.readdirSync(installDir).find((name) => /^uninstall.*\.exe$/i.test(name));
      if (found) uninstaller = path.join(installDir, found);
    } catch {
      /* keep default */
    }
    const script = path.join(tempDir, `scholarflow-uninstall-${stamp}.cmd`);
    fs.writeFileSync(script, windowsScript(pid), 'utf8');
    spawn('cmd.exe', ['/c', script, dataDir, uninstaller, deleteData ? '1' : '0', installDir], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
    return;
  }

  const bundle = path.resolve(path.dirname(app.getPath('exe')), '..', '..');
  const script = path.join(tempDir, `scholarflow-uninstall-${stamp}.sh`);
  const content = macScript({
    pid,
    dataDir,
    bundle: process.platform === 'darwin' ? bundle : null,
    deleteData,
    scriptPath: script,
  });
  fs.writeFileSync(script, content, { mode: 0o700 });
  spawn('/bin/bash', [script], { detached: true, stdio: 'ignore' }).unref();
}

let uninstallBusy = false;

async function uninstallFlow() {
  if (!isPackaged) {
    return { ok: false, error: '开发模式不支持一键卸载，请直接结束进程并删除目录。' };
  }
  if (uninstallBusy) return { ok: false, error: '正在卸载，请稍候。' };
  uninstallBusy = true;
  try {
    const options = {
      type: 'warning',
      title: '卸载 ScholarFlow',
      message: '确定要卸载 ScholarFlow 吗？',
      detail:
        '应用本体、开始菜单/桌面快捷方式与后台服务会被删除。\n\n' +
        '勾选下面的选项会同时删除本机数据库、模型 API Key 与缓存（不可恢复）。\n' +
        '工作目录中已经生成的文件不会被删除。',
      buttons: ['取消', '卸载'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      checkboxLabel: '同时删除本机数据与 API Key',
      checkboxChecked: false,
    };
    const answer = mainWindow
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options);
    if (answer.response !== 1) return { ok: false, canceled: true };

    scheduleUninstall(Boolean(answer.checkboxChecked));
    quitting = true;
    setTimeout(() => app.quit(), 200);
    return { ok: true, deleteData: Boolean(answer.checkboxChecked) };
  } finally {
    uninstallBusy = false;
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
  let lastRendererRecovery = 0;
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    logCrash('render-process-gone', JSON.stringify(details));
    if (!quitting && mainWindow && Date.now() - lastRendererRecovery > 10000) {
      lastRendererRecovery = Date.now();
      mainWindow.reload();
    }
  });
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
        { type: 'separator' },
        {
          label: '卸载 ScholarFlow…',
          click: () => {
            uninstallFlow();
          },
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

  ipcMain.handle('sf:select-file', async (event, options = {}) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const config = {
      title: typeof options.title === 'string' && options.title ? options.title : '选择文件',
      defaultPath:
        typeof options.defaultPath === 'string' && options.defaultPath
          ? options.defaultPath
          : app.getPath('home'),
      buttonLabel: '使用此文件',
      properties: ['openFile'],
      ...(process.platform === 'win32' ? { filters: [{ name: 'Python', extensions: ['exe'] }] } : {}),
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
    packaged: isPackaged,
  }));

  ipcMain.handle('sf:uninstall', () => uninstallFlow());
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
