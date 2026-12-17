import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getWorkspace, saveWorkspace } from './workspace.js';
import { testPythonEnvironment } from './python.js';

const execFileAsync = promisify(execFile);
const DEFAULT_PACKAGES = ['pandas', 'numpy', 'matplotlib', 'seaborn'];
const jobs = new Map();

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function pushLog(job, chunk) {
  const text = String(chunk || '').replace(/\r/g, '').replace(/\u001b\[[0-9;]*m/g, '');
  for (const line of text.split('\n')) {
    const value = line.trimEnd();
    if (!value) continue;
    job.logs.push(value.slice(0, 2000));
  }
  if (job.logs.length > 600) job.logs.splice(0, job.logs.length - 600);
  job.updatedAt = Date.now();
}

function runCommand(command, args, options, job) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let stderrTail = '';
    const finish = (err) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };
    const child = spawn(command, args, {
      cwd: options.cwd,
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUNBUFFERED: '1',
        PIP_DISABLE_PIP_VERSION_CHECK: '1',
      },
    });
    const timer = options.timeout
      ? setTimeout(() => {
        child.kill();
        finish(httpError(`命令超时（${Math.round(options.timeout / 1000)} 秒）`));
      }, options.timeout)
      : null;
    child.stdout.on('data', (data) => pushLog(job, data));
    child.stderr.on('data', (data) => {
      stderrTail = `${stderrTail}${data}`.slice(-1600);
      pushLog(job, data);
    });
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      finish(err);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (code === 0) finish();
      else finish(httpError(`命令退出码 ${code}${stderrTail ? `：${stderrTail.trim().slice(-320)}` : ''}`));
    });
  });
}

async function findBasePython() {
  const candidates =
    process.platform === 'win32'
      ? [
        { command: 'py', prefix: ['-3'] },
        { command: 'python', prefix: [] },
        { command: 'python3', prefix: [] },
      ]
      : [
        { command: 'python3', prefix: [] },
        { command: 'python', prefix: [] },
      ];
  for (const candidate of candidates) {
    try {
      const res = await execFileAsync(candidate.command, [...candidate.prefix, '--version'], {
        timeout: 5000,
        windowsHide: true,
      });
      if (/Python 3/i.test(`${res.stdout || ''}${res.stderr || ''}`)) return candidate;
    } catch {
      /* try next */
    }
  }
  throw httpError('未找到系统 Python 3，请先安装 Python 并确保 python 或 python3 可在终端运行');
}

function normalizePackages(value) {
  const raw = Array.isArray(value) && value.length ? value : DEFAULT_PACKAGES;
  if (raw.length > 40) throw httpError('一次最多安装 40 个包');
  return raw.map((item) => {
    const name = String(item || '').trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*(?:[<>=!~]=?[A-Za-z0-9._-]+)?$/.test(name)) {
      throw httpError(`包名不合法：${name}`);
    }
    return name;
  });
}

function venvPythonPath(venvDir) {
  if (process.platform === 'win32') return path.join(venvDir, 'Scripts', 'python.exe');
  const python3 = path.join(venvDir, 'bin', 'python3');
  if (fs.existsSync(python3)) return python3;
  return path.join(venvDir, 'bin', 'python');
}

export function startPythonSetup({ root, indexUrl, packages } = {}) {
  const ws = getWorkspace();
  const targetRoot = String(root || ws.root || '').trim();
  if (!targetRoot) throw httpError('请先设置工作目录');
  if (!path.isAbsolute(targetRoot)) throw httpError('工作目录必须是绝对路径');
  const index = String(indexUrl || '').trim();
  if (index && !/^https?:\/\//i.test(index)) throw httpError('pip 镜像地址必须以 http:// 或 https:// 开头');
  const list = normalizePackages(packages);

  fs.mkdirSync(targetRoot, { recursive: true });
  const venvDir = path.join(targetRoot, '.venv');
  const job = {
    id: crypto.randomUUID(),
    status: 'running',
    logs: [],
    error: null,
    result: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  jobs.set(job.id, job);

  (async () => {
    try {
      pushLog(job, `工作目录：${targetRoot}`);
      let python = venvPythonPath(venvDir);
      if (!fs.existsSync(python)) {
        pushLog(job, '未找到 .venv，正在创建虚拟环境…');
        const base = await findBasePython();
        await runCommand(base.command, [...base.prefix, '-m', 'venv', venvDir], {
          cwd: targetRoot,
          timeout: 180000,
        }, job);
        python = venvPythonPath(venvDir);
        if (!fs.existsSync(python)) throw httpError('虚拟环境创建完成，但未找到 Python 解释器');
      } else {
        pushLog(job, '检测到已有虚拟环境 .venv，直接安装依赖。');
      }

      pushLog(job, `解释器：${python}`);
      pushLog(job, `正在安装：${list.join(', ')}`);
      const args = ['-m', 'pip', 'install', '--no-input', '--timeout', '60', '--retries', '2', ...list];
      if (index) args.push('--index-url', index);
      await runCommand(python, args, { cwd: targetRoot, timeout: 900000 }, job);

      pushLog(job, '正在检查依赖…');
      const test = await testPythonEnvironment(python);
      if (!test.ok) {
        throw httpError(test.error || `依赖安装完成但缺少：${(test.missing || []).join(', ')}`);
      }
      saveWorkspace({ root: targetRoot, folders: ws.folders, python });
      job.result = { root: targetRoot, python, test };
      job.status = 'done';
      pushLog(job, '绘图环境已就绪。');
    } catch (err) {
      job.status = 'error';
      job.error = err.message || '安装失败';
      pushLog(job, `失败：${job.error}`);
    } finally {
      job.updatedAt = Date.now();
      const timer = setTimeout(() => jobs.delete(job.id), 20 * 60 * 1000);
      if (typeof timer.unref === 'function') timer.unref();
    }
  })();

  return job;
}

export function getPythonSetup(id) {
  const job = jobs.get(String(id || ''));
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    logs: job.logs.slice(-200),
    error: job.error,
    result: job.result,
    elapsedMs: Date.now() - job.createdAt,
  };
}
