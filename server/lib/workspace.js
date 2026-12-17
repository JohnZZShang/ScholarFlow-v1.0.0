import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { one, run, now, json } from '../db.js';

const KEY = 'workspace';
export const WORKSPACE_MODULES = [
  { key: 'learn', label: '课程学习', defaultFolder: 'materials' },
  { key: 'ideate', label: '想法点子', defaultFolder: 'ideas' },
  { key: 'design', label: '实验设计', defaultFolder: 'protocols' },
  { key: 'analyze', label: '数据展示', defaultFolder: 'figures' },
  { key: 'write', label: '论文写作', defaultFolder: 'writing' },
];

const moduleKeys = new Set(WORKSPACE_MODULES.map((m) => m.key));

const expandHome = (value) => {
  const text = String(value || '').trim();
  if (text === '~') return os.homedir();
  if (text.startsWith('~/') || text.startsWith('~\\')) return path.join(os.homedir(), text.slice(2));
  return text;
};

export function getWorkspace() {
  const row = one('SELECT value FROM settings WHERE key = ?', KEY);
  const saved = row ? json(row.value, {}) : {};
  return {
    root: typeof saved.root === 'string' ? saved.root : '',
    folders: saved.folders && typeof saved.folders === 'object' ? saved.folders : {},
    python: typeof saved.python === 'string' ? saved.python : '',
  };
}

export function detectPythonCandidates(root) {
  const base = expandHome(root);
  if (!base) return [];
  const names =
    process.platform === 'win32'
      ? ['Scripts/python.exe', 'Scripts/python3.exe']
      : ['bin/python3', 'bin/python'];
  const envs = ['.venv', 'venv', 'env', '.env'];
  const found = [];
  for (const env of envs) {
    for (const name of names) {
      const file = path.join(base, env, name);
      if (fs.existsSync(file)) found.push(file);
    }
  }
  return [...new Set(found)];
}

function normalizePythonPath(value) {
  const text = expandHome(value);
  if (!text) return '';
  if (!path.isAbsolute(text)) {
    const err = new Error('Python 解释器必须是绝对路径');
    err.status = 400;
    throw err;
  }
  try {
    const stat = fs.statSync(text);
    if (stat.isDirectory()) {
      const names =
        process.platform === 'win32'
          ? ['Scripts/python.exe', 'Scripts/python3.exe']
          : ['bin/python3', 'bin/python'];
      for (const name of names) {
        const candidate = path.join(text, name);
        if (fs.existsSync(candidate)) return candidate;
      }
      const err = new Error('所选文件夹不是可识别的虚拟环境（缺少 Scripts/python.exe 或 bin/python）');
      err.status = 400;
      throw err;
    }
    if (!stat.isFile()) {
      const err = new Error('Python 解释器路径不是文件');
      err.status = 400;
      throw err;
    }
    return text;
  } catch (err) {
    if (err.status) throw err;
    if (err.code === 'ENOENT') {
      const missing = new Error('Python 解释器路径不存在，请先创建虚拟环境或检查路径');
      missing.status = 400;
      throw missing;
    }
    const invalid = new Error(`无法读取 Python 解释器路径：${err.message}`);
    invalid.status = 400;
    throw invalid;
  }
}

function resolveFolder(root, folder, fallbackFolder) {
  const value = expandHome(folder || fallbackFolder);
  if (!value) return root || null;
  if (path.isAbsolute(value)) return value;
  if (!root) return null;
  return path.join(root, value);
}

export function resolvedWorkspace() {
  return resolvedWorkspaceWith(getWorkspace());
}

export function saveWorkspace({ root, folders, python }) {
  const cleanRoot = expandHome(root);
  if (cleanRoot && !path.isAbsolute(cleanRoot)) {
    const err = new Error('工作目录必须是绝对路径');
    err.status = 400;
    throw err;
  }
  const cleanFolders = {};
  if (folders && typeof folders === 'object') {
    for (const m of WORKSPACE_MODULES) {
      const value = expandHome(folders[m.key]);
      if (value) cleanFolders[m.key] = value;
    }
  }
  const cleanPython = normalizePythonPath(python);
  if (cleanRoot) fs.mkdirSync(cleanRoot, { recursive: true });
  const result = resolvedWorkspaceWith({ root: cleanRoot, folders: cleanFolders, python: cleanPython });
  for (const dir of Object.values(result.resolved)) {
    if (dir) fs.mkdirSync(dir, { recursive: true });
  }
  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    KEY,
    JSON.stringify({ root: cleanRoot, folders: cleanFolders, python: cleanPython }),
  );
  return result;
}

function resolvedWorkspaceWith(ws) {
  const resolved = {};
  for (const m of WORKSPACE_MODULES) {
    const dir = resolveFolder(ws.root, ws.folders[m.key], m.defaultFolder);
    resolved[m.key] = dir || null;
  }
  const pythonCandidates = detectPythonCandidates(ws.root);
  return {
    ...ws,
    resolved,
    pythonCandidates,
    pythonEffective: ws.python || pythonCandidates[0] || '',
  };
}

export function safeName(name, fallback = 'untitled') {
  const value = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '');
  return value || fallback;
}

export function targetDir(moduleKey, sub = '') {
  if (!moduleKeys.has(moduleKey)) return null;
  const { resolved } = resolvedWorkspace();
  const base = resolved[moduleKey];
  if (!base) return null;
  const dir = sub ? path.join(base, sub) : base;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveArtifact(moduleKey, sub, filename, content) {
  try {
    const dir = targetDir(moduleKey, sub);
    if (!dir) return null;
    const file = path.join(dir, safeName(filename));
    fs.writeFileSync(file, content);
    return file;
  } catch {
    return null;
  }
}
