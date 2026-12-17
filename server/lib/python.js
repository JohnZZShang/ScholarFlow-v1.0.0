import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { TMP_DIR } from '../db.js';
import { detectPythonCandidates, resolvedWorkspace } from './workspace.js';

const execFileAsync = promisify(execFile);

let pythonCache = null;
let pythonCacheKey = '';

async function probePython(command) {
  const res = await execFileAsync(command, ['--version'], { timeout: 5000, windowsHide: true });
  const version = `${res.stdout || ''}${res.stderr || ''}`.trim();
  if (!/Python 3/i.test(version)) throw new Error(version || '不是 Python 3');
  return version;
}

export async function resolvePython() {
  const ws = resolvedWorkspace();
  const key = `${ws.python}|${ws.root}`;
  if (pythonCache && pythonCacheKey === key) return pythonCache;

  const candidates = [];
  if (ws.python) candidates.push({ command: ws.python, source: 'configured' });
  for (const file of detectPythonCandidates(ws.root)) {
    if (!candidates.some((candidate) => candidate.command === file)) {
      candidates.push({ command: file, source: 'venv' });
    }
  }
  const systemCommands = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
  for (const command of systemCommands) candidates.push({ command, source: 'system' });

  for (const candidate of candidates) {
    try {
      const version = await probePython(candidate.command);
      pythonCache = { ...candidate, version };
      pythonCacheKey = key;
      return pythonCache;
    } catch {
      /* try next candidate */
    }
  }
  throw new Error('未检测到可用的 Python 3。请在「工作目录」中创建虚拟环境并指定解释器（例如 .venv），再安装 pandas / numpy / matplotlib / seaborn。');
}

function venvRootFor(command) {
  const normalized = String(command || '').replace(/\\/g, '/');
  if (/\/Scripts\/[^/]+$/i.test(normalized) || /\/bin\/[^/]+$/.test(normalized)) {
    return path.dirname(path.dirname(command));
  }
  return '';
}

const PREAMBLE = `import os
os.environ.setdefault("MPLBACKEND", "Agg")
import matplotlib
matplotlib.use("Agg")
`;

const POSTAMBLE = `
try:
    import matplotlib.pyplot as plt
    if plt.get_fignums():
        plt.savefig("fig.png", dpi=170, bbox_inches="tight", facecolor="white")
        print("[ScholarFlow] 已生成图像 fig.png")
except Exception as _err:
    print("[ScholarFlow] 图像保存失败:", _err)
`;

export async function runPython(code, csvText, extraFiles = null) {
  const workspaceDir = resolvedWorkspace().resolved.analyze;
  let dir = null;
  if (workspaceDir) {
    try {
      fs.mkdirSync(workspaceDir, { recursive: true });
      dir = fs.mkdtempSync(path.join(workspaceDir, 'run-'));
    } catch {
      dir = null;
    }
  }
  if (!dir) dir = fs.mkdtempSync(path.join(TMP_DIR, 'run-'));

  const started = Date.now();
  try {
    if (csvText) fs.writeFileSync(path.join(dir, 'data.csv'), csvText, 'utf8');
    if (extraFiles && typeof extraFiles === 'object') {
      for (const [name, content] of Object.entries(extraFiles)) {
        if (!name || path.basename(name) !== name) continue;
        fs.writeFileSync(path.join(dir, name), String(content ?? ''), 'utf8');
      }
    }
    fs.writeFileSync(path.join(dir, 'main.py'), `${PREAMBLE}\n${code}\n${POSTAMBLE}`, 'utf8');

    let python = null;
    let stdout = '';
    let stderr = '';
    let ok = true;
    try {
      python = await resolvePython();
    } catch (err) {
      ok = false;
      stderr = err.message;
    }

    if (python) {
      try {
        const venvRoot = venvRootFor(python.command);
        const res = await execFileAsync(python.command, ['main.py'], {
          cwd: dir,
          timeout: 30000,
          maxBuffer: 4 * 1024 * 1024,
          windowsHide: true,
          env: {
            ...process.env,
            MPLBACKEND: 'Agg',
            MPLCONFIGDIR: path.join(dir, '.mpl'),
            PYTHONIOENCODING: 'utf-8',
            HOME: dir,
            USERPROFILE: dir,
            PATH: `${path.dirname(python.command)}${path.delimiter}${process.env.PATH || ''}`,
            ...(venvRoot ? { VIRTUAL_ENV: venvRoot } : {}),
          },
        });
        stdout = res.stdout;
        stderr = res.stderr;
      } catch (err) {
        ok = false;
        stdout = err.stdout || '';
        stderr = err.stderr || err.message || '运行失败';
        if (err.killed) stderr += '\n[ScholarFlow] 运行超时（30 秒），已终止。';
      }
    }

    const missing = /ModuleNotFoundError: No module named '([^']+)'/.exec(stderr);
    if (missing) {
      stderr += `\n[ScholarFlow] 当前 Python 环境缺少 ${missing[1]}。请在「工作目录」中指定已安装依赖的虚拟环境，或在其中运行：\n  python -m pip install pandas numpy matplotlib seaborn`;
    }

    const figPath = path.join(dir, 'fig.png');
    const image = fs.existsSync(figPath) ? fs.readFileSync(figPath).toString('base64') : null;
    return {
      ok,
      stdout,
      stderr,
      image,
      duration: Date.now() - started,
      python: python
        ? { command: python.command, source: python.source, version: python.version }
        : null,
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function testPythonEnvironment(command) {
  let target = String(command || '').trim();
  if (!target) {
    try {
      target = (await resolvePython()).command;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
  try {
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
      const names =
        process.platform === 'win32'
          ? ['Scripts/python.exe', 'Scripts/python3.exe']
          : ['bin/python3', 'bin/python'];
      target = names.map((name) => path.join(target, name)).find((file) => fs.existsSync(file)) || target;
    }
    const script = [
      'import json, sys',
      'info = {"version": sys.version.split()[0], "executable": sys.executable}',
      'for name in ("numpy", "pandas", "matplotlib", "seaborn"):',
      '    try:',
      '        mod = __import__(name)',
      '        info[name] = getattr(mod, "__version__", "installed")',
      '    except Exception:',
      '        info[name] = None',
      'print(json.dumps(info))',
    ].join('\n');
    const res = await execFileAsync(target, ['-c', script], {
      timeout: 20000,
      windowsHide: true,
      env: { ...process.env, MPLBACKEND: 'Agg', PYTHONIOENCODING: 'utf-8' },
    });
    const lines = String(res.stdout || '').trim().split(/\r?\n/).filter(Boolean);
    const info = JSON.parse(lines[lines.length - 1] || '{}');
    const packages = ['numpy', 'pandas', 'matplotlib', 'seaborn'];
    const missing = packages.filter((name) => !info[name]);
    return {
      ok: missing.length === 0,
      command: target,
      version: info.version || '',
      executable: info.executable || target,
      packages: Object.fromEntries(packages.map((name) => [name, info[name] || null])),
      missing,
      stderr: String(res.stderr || '').trim(),
    };
  } catch (err) {
    return {
      ok: false,
      command: target,
      error: err.message || '无法运行该 Python 解释器',
      stderr: String(err.stderr || '').trim(),
    };
  }
}

export function hasR() {
  const paths = (process.env.PATH || '').split(path.delimiter);
  const names = process.platform === 'win32' ? ['Rscript.exe', 'Rscript'] : ['Rscript'];
  return paths.some((p) => p && names.some((name) => fs.existsSync(path.join(p, name))));
}
