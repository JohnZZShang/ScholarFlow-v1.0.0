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
  };
}

function resolveFolder(root, folder, fallbackFolder) {
  const value = expandHome(folder || fallbackFolder);
  if (!value) return root || null;
  if (path.isAbsolute(value)) return value;
  if (!root) return null;
  return path.join(root, value);
}

export function resolvedWorkspace() {
  const ws = getWorkspace();
  const resolved = {};
  for (const m of WORKSPACE_MODULES) {
    const dir = resolveFolder(ws.root, ws.folders[m.key], m.defaultFolder);
    resolved[m.key] = dir || null;
  }
  return { ...ws, resolved };
}

export function saveWorkspace({ root, folders }) {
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
  if (cleanRoot) fs.mkdirSync(cleanRoot, { recursive: true });
  const result = resolvedWorkspaceWith({ root: cleanRoot, folders: cleanFolders });
  for (const dir of Object.values(result.resolved)) {
    if (dir) fs.mkdirSync(dir, { recursive: true });
  }
  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    KEY,
    JSON.stringify({ root: cleanRoot, folders: cleanFolders }),
  );
  return result;
}

function resolvedWorkspaceWith(ws) {
  const resolved = {};
  for (const m of WORKSPACE_MODULES) {
    const dir = resolveFolder(ws.root, ws.folders[m.key], m.defaultFolder);
    resolved[m.key] = dir || null;
  }
  return { ...ws, resolved };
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
