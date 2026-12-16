'use strict';

/**
 * Prepare the pieces electron-builder copies into the app bundle:
 *   1. prod-deps/node_modules  — express and its pure-JS dependencies
 *   2. runtime/node(.exe)      — a standalone Node 24 binary (node:sqlite support)
 *
 * Run from the desktop directory: npm run prepare:runtime
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

const DESKTOP = path.resolve(__dirname, '..');
const PROJECT = path.resolve(DESKTOP, '..');
const NODE_VERSION = process.env.SCHOLARFLOW_NODE_VERSION || 'v24.1.0';
const platform = process.platform;
const arch = process.env.SCHOLARFLOW_TARGET_ARCH || process.arch;

function download(url, dest, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error(`重定向过多：${url}`));
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 180000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
        res.resume();
        resolve(download(res.headers.location, dest, redirects + 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`下载失败 ${res.statusCode}：${url}`));
        return;
      }
      const file = fs.createWriteStream(dest);
      const total = Number(res.headers['content-length'] || 0);
      let received = 0;
      let lastReport = 0;
      res.on('data', (chunk) => {
        received += chunk.length;
        if (total && Date.now() - lastReport > 2000) {
          lastReport = Date.now();
          process.stdout.write(`  下载 ${Math.round((received / total) * 100)}%\n`);
        }
      });
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve(dest)));
      file.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('下载超时')));
    req.on('error', reject);
  });
}

function archiveFor() {
  if (platform === 'win32') {
    return {
      file: `node-${NODE_VERSION}-win-${arch}.zip`,
      dir: `node-${NODE_VERSION}-win-${arch}`,
      binary: 'node.exe',
    };
  }
  const platformName = platform === 'darwin' ? 'darwin' : 'linux';
  return {
    file: `node-${NODE_VERSION}-${platformName}-${arch}.tar.gz`,
    dir: `node-${NODE_VERSION}-${platformName}-${arch}`,
    binary: path.join('bin', 'node'),
  };
}

async function ensureRuntime() {
  const meta = archiveFor();
  const runtimeDir = path.join(DESKTOP, 'runtime');
  const target = path.join(runtimeDir, platform === 'win32' ? 'node.exe' : 'node');
  const stamp = path.join(runtimeDir, 'version.txt');
  if (fs.existsSync(target) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === NODE_VERSION) {
    console.log(`内置 Node 运行时已就绪：${NODE_VERSION}`);
    return;
  }

  const downloadDir = path.join(DESKTOP, '.runtime-download');
  fs.rmSync(downloadDir, { recursive: true, force: true });
  fs.mkdirSync(downloadDir, { recursive: true });
  const archive = path.join(downloadDir, meta.file);
  const url = `https://nodejs.org/dist/${NODE_VERSION}/${meta.file}`;
  console.log(`下载 Node ${NODE_VERSION} 运行时：${url}`);
  await download(url, archive);

  const extractDir = path.join(downloadDir, 'extract');
  fs.mkdirSync(extractDir, { recursive: true });
  try {
    execFileSync('tar', ['-xf', archive, '-C', extractDir], { stdio: 'inherit' });
  } catch (err) {
    if (platform === 'win32') {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -LiteralPath '${archive}' -DestinationPath '${extractDir}' -Force`,
        ],
        { stdio: 'inherit' },
      );
    } else {
      throw err;
    }
  }

  const source = path.join(extractDir, meta.dir, meta.binary);
  if (!fs.existsSync(source)) throw new Error(`解压后找不到 Node 可执行文件：${source}`);
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.copyFileSync(source, target);
  if (platform !== 'win32') fs.chmodSync(target, 0o755);
  fs.writeFileSync(stamp, `${NODE_VERSION}\n`);
  fs.rmSync(downloadDir, { recursive: true, force: true });
  console.log(`内置 Node 运行时已写入：${target}`);
}

function ensureProdDeps() {
  const depsDir = path.join(DESKTOP, 'prod-deps');
  const runtimeDependencies = ['express', 'jszip', 'pdfjs-dist'];
  const rootPkg = JSON.parse(fs.readFileSync(path.join(PROJECT, 'package.json'), 'utf8'));
  const dependencies = Object.fromEntries(
    runtimeDependencies.map((name) => [name, rootPkg.dependencies?.[name] || '*']),
  );
  const marker = runtimeDependencies.map((name) => path.join(depsDir, 'node_modules', name, 'package.json'));
  if (marker.every((file) => fs.existsSync(file))) {
    console.log('后端生产依赖已就绪');
    return;
  }
  fs.mkdirSync(depsDir, { recursive: true });
  fs.writeFileSync(
    path.join(depsDir, 'package.json'),
    `${JSON.stringify(
      {
        name: 'scholarflow-server-deps',
        private: true,
        version: '1.0.0',
        description: 'Runtime dependencies bundled inside the ScholarFlow desktop app',
        dependencies,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`安装后端生产依赖（${runtimeDependencies.join('、')}）…`);
  execFileSync(platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--omit=dev', '--omit=optional', '--no-audit', '--no-fund'], {
    cwd: depsDir,
    stdio: 'inherit',
    shell: platform === 'win32',
  });
}

(async () => {
  ensureProdDeps();
  await ensureRuntime();
  console.log('桌面版构建资源准备完成');
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
