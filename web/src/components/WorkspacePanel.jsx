import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Btn, Modal, Field, Pill, Loading } from './UI';

const bridge = () => (typeof window === 'undefined' ? null : window.scholarflow);

export default function WorkspacePanel({ open, onClose, notify }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [root, setRoot] = useState('');
  const [folders, setFolders] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [appInfo, setAppInfo] = useState(null);
  const [uninstalling, setUninstalling] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const d = await api('/workspace');
      setData(d);
      setRoot(d.root || '');
      setFolders(d.folders || {});
      const app = bridge();
      if (app?.info) {
        try {
          setAppInfo(await app.info());
        } catch {
          setAppInfo(null);
        }
      }
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = async (key) => {
    const app = bridge();
    if (!app?.selectFolder) {
      notify(t('浏览器中无法调用系统文件夹选择器，请直接粘贴绝对路径'), 'error');
      return;
    }
    const current = key === 'root' ? root : folders[key];
    const picked = await app.selectFolder({ title: t('选择文件夹'), defaultPath: current || root || '' });
    if (!picked) return;
    if (key === 'root') {
      setRoot(picked);
    } else {
      setFolders((prev) => ({ ...prev, [key]: picked }));
    }
  };

  const save = async () => {
    try {
      setBusy(true);
      const d = await api('/workspace', { method: 'PUT', body: { root, folders } });
      setData(d);
      setRoot(d.root || '');
      setFolders(d.folders || {});
      notify(t('工作目录已保存'));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    if (!window.confirm(t('清空工作目录设置？已保存到磁盘的文件不会被删除。'))) return;
    try {
      setBusy(true);
      const d = await api('/workspace', { method: 'PUT', body: { root: '', folders: {} } });
      setData(d);
      setRoot('');
      setFolders({});
      notify(t('已清空工作目录设置'));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openFolder = async (dir) => {
    if (!dir) return;
    const app = bridge();
    if (!app?.openPath) {
      notify(t('浏览器中无法打开本地文件夹，请手动前往该路径'), 'error');
      return;
    }
    const res = await app.openPath(dir);
    if (res && res.ok === false) notify(res.error || t('打开失败'), 'error');
  };

  const uninstall = async () => {
    const app = bridge();
    if (!app?.uninstall || !appInfo?.packaged) {
      notify(t('仅桌面安装版支持一键卸载'), 'error');
      return;
    }
    try {
      setUninstalling(true);
      const res = await app.uninstall();
      if (res?.error) notify(res.error, 'error');
      if (res?.error || res?.canceled) setUninstalling(false);
    } catch (e) {
      notify(e.message, 'error');
      setUninstalling(false);
    }
  };

  const modules = data?.modules || [];
  const resolved = data?.resolved || {};

  return (
    <Modal open={open} title={t('工作目录')} onClose={onClose}>
      {loading && !data ? (
        <Loading text={t('读取中…')} />
      ) : (
        <>
          <p className="page-desc" style={{ marginTop: 0 }}>
            {t('设置一个本机根目录后，各模块生成的原始材料、方案、图表与草稿会自动写入对应文件夹；留空则只保存在应用数据库。')}
          </p>
          <div className="row" style={{ marginBottom: 14, gap: 6 }}>
            <Pill tone={data?.desktop ? 'accent' : ''}>
              {data?.desktop ? t('桌面版') : t('浏览器版')}
            </Pill>
            {!bridge()?.selectFolder && <Pill>{t('需桌面版才能弹出系统选择器')}</Pill>}
            {data?.desktop && <Pill tone="teal">{t('文件直接写入本机磁盘')}</Pill>}
          </div>

          {data?.preview && (
            <div className="quote" style={{ marginBottom: 14 }}>
              {t('在线预览不写入服务器文件夹；请下载桌面版设置工作目录。')}
            </div>
          )}

          <Field label={t('根目录')} hint={t('例如 D:\\ScholarFlow 或 /Users/你的名字/ScholarFlow；必须是不存在的文件夹也可以，保存时自动创建。')}>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                value={root}
                placeholder="D:\\ScholarFlow"
                disabled={data?.preview}
                onChange={(e) => setRoot(e.target.value)}
              />
              <Btn size="sm" disabled={data?.preview} onClick={() => pick('root')}>{t('选择')}</Btn>
            </div>
          </Field>

          <div className="ws-grid">
            {modules.map((m) => {
              const dir = resolved[m.key];
              return (
                <div className="ws-row" key={m.key}>
                  <div className="ws-module">
                    <div className="ws-name">{t(m.label)}</div>
                    <div className="ws-default">{t('默认子目录：{folder}', { folder: m.defaultFolder })}</div>
                  </div>
                  <div className="ws-input">
                    <input
                      className="input"
                      value={folders[m.key] || ''}
                      placeholder={m.defaultFolder}
                      disabled={data?.preview}
                      onChange={(e) => setFolders((prev) => ({ ...prev, [m.key]: e.target.value }))}
                    />
                    <div className="ws-path" title={dir || ''}>
                      {dir || t('未启用：仅保存在数据库')}
                    </div>
                  </div>
                  <div className="ws-actions">
                    <Btn size="sm" variant="ghost" disabled={data?.preview} onClick={() => pick(m.key)}>{t('选择')}</Btn>
                    <Btn size="sm" variant="ghost" disabled={!dir} onClick={() => openFolder(dir)}>{t('打开')}</Btn>
                  </div>
                </div>
              );
            })}
          </div>

          {data?.dataDir && (
            <div className="ws-data">
              <span className="dim">{t('应用数据（数据库与运行缓存）')}</span>
              <span className="mono">{data.dataDir}</span>
              <Btn size="sm" variant="ghost" onClick={() => openFolder(data.dataDir)}>{t('打开')}</Btn>
            </div>
          )}

          {appInfo?.packaged && (
            <div className="ws-danger">
              <div>
                <div className="ws-danger-title">{t('卸载 ScholarFlow')}</div>
                <div className="ws-danger-desc">
                  {t('会询问是否同时删除本机数据与 API Key；工作目录中的文件不会被删除。')}
                </div>
              </div>
              <Btn size="sm" variant="danger" onClick={uninstall} loading={uninstalling}>{t('卸载…')}</Btn>
            </div>
          )}

          <div className="row mt-16" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <Btn size="sm" variant="ghost" onClick={clearAll} disabled={busy || data?.preview}>{t('清空路径')}</Btn>
            <Btn size="sm" variant="ghost" onClick={onClose}>{t('取消')}</Btn>
            <Btn size="sm" variant="primary" onClick={save} loading={busy} disabled={data?.preview}>{t('保存设置')}</Btn>
          </div>
        </>
      )}
    </Modal>
  );
}
