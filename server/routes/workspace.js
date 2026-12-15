import { Router } from 'express';
import { getWorkspace, resolvedWorkspace, saveArtifact, saveWorkspace, WORKSPACE_MODULES } from '../lib/workspace.js';

export const workspaceRouter = Router();

workspaceRouter.get('/', (req, res) => {
  res.json({
    ...resolvedWorkspace(),
    modules: WORKSPACE_MODULES,
    desktop: Boolean(process.env.SCHOLARFLOW_DESKTOP),
    preview: process.env.SCHOLARFLOW_PREVIEW === '1',
    dataDir: process.env.SCHOLARFLOW_DATA_DIR || null,
  });
});

workspaceRouter.put('/', (req, res) => {
  if (process.env.SCHOLARFLOW_PREVIEW === '1') {
    return res.status(403).json({ error: '在线预览不写入服务器文件夹；请下载桌面版设置工作目录。' });
  }
  try {
    const result = saveWorkspace({
      root: req.body?.root,
      folders: req.body?.folders,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

workspaceRouter.post('/save', (req, res) => {
  if (process.env.SCHOLARFLOW_PREVIEW === '1') {
    return res.status(403).json({ error: '在线预览不写入服务器文件夹；请下载桌面版设置工作目录。' });
  }
  const moduleKey = String(req.body?.module || '');
  const filename = String(req.body?.filename || '').trim();
  const content = req.body?.content;
  if (!WORKSPACE_MODULES.some((m) => m.key === moduleKey)) {
    return res.status(400).json({ error: '未知模块' });
  }
  if (!filename) return res.status(400).json({ error: '缺少文件名' });
  if (typeof content !== 'string' || content.length > 5 * 1024 * 1024) {
    return res.status(400).json({ error: '文件内容为空或超过 5MB' });
  }
  const saved = saveArtifact(moduleKey, '', filename, content);
  if (!saved) return res.status(409).json({ error: '尚未设置工作目录，请先在「工作目录」中选择文件夹' });
  res.json({ path: saved });
});

workspaceRouter.get('/current', (req, res) => {
  res.json(getWorkspace());
});
