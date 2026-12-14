import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { TMP_DIR } from '../db.js';

const execFileAsync = promisify(execFile);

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

export async function runPython(code, csvText) {
  const dir = fs.mkdtempSync(path.join(TMP_DIR, 'run-'));
  const started = Date.now();
  try {
    if (csvText) fs.writeFileSync(path.join(dir, 'data.csv'), csvText, 'utf8');
    fs.writeFileSync(path.join(dir, 'main.py'), `${PREAMBLE}\n${code}\n${POSTAMBLE}`, 'utf8');
    let stdout = '';
    let stderr = '';
    let ok = true;
    try {
      const res = await execFileAsync('python3', ['main.py'], {
        cwd: dir,
        timeout: 30000,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          ...process.env,
          MPLBACKEND: 'Agg',
          MPLCONFIGDIR: path.join(dir, '.mpl'),
          PYTHONIOENCODING: 'utf-8',
          HOME: dir,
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

    const figPath = path.join(dir, 'fig.png');
    const image = fs.existsSync(figPath) ? fs.readFileSync(figPath).toString('base64') : null;
    return { ok, stdout, stderr, image, duration: Date.now() - started };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function hasR() {
  const paths = (process.env.PATH || '').split(':');
  return paths.some((p) => p && fs.existsSync(path.join(p, 'Rscript')));
}
