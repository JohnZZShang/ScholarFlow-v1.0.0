import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Btn, Modal, Pill, Field, Loading } from './UI';

const OPENAI_BASE = 'https://api.openai.com/v1';
const ANTHROPIC_BASE = 'https://api.anthropic.com/v1';

const EMPTY_FORM = {
  id: null,
  name: '',
  provider: 'openai',
  baseUrl: OPENAI_BASE,
  model: '',
  apiKey: '',
};

export default function ModelsPanel({ open, onClose, notify, onSaved }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('single');
  const [defaultId, setDefaultId] = useState(null);
  const [mapping, setMapping] = useState({});
  const [form, setForm] = useState(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [tests, setTests] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const d = await api('/models');
      setData(d);
      setMode(d.settings.mode);
      setDefaultId(d.settings.defaultProfileId || d.profiles[0]?.id || null);
      setMapping(d.settings.modules || {});
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      load();
      setForm(EMPTY_FORM);
      setFormOpen(false);
      setTests({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const profiles = data?.profiles || [];
  const modules = data?.modules || [];

  const startEdit = (p) => {
    setForm({
      id: p.id,
      name: p.name,
      provider: p.provider || 'openai',
      baseUrl: p.baseUrl,
      model: p.model,
      apiKey: '',
    });
    setFormOpen(true);
  };

  const changeProvider = (provider) => {
    setForm((prev) => {
      const isDefault = !prev.baseUrl || prev.baseUrl === OPENAI_BASE || prev.baseUrl === ANTHROPIC_BASE;
      return {
        ...prev,
        provider,
        baseUrl: isDefault ? (provider === 'anthropic' ? ANTHROPIC_BASE : OPENAI_BASE) : prev.baseUrl,
      };
    });
  };

  const saveProfile = async () => {
    if (!form.name.trim() || !form.model.trim()) return notify(t('请填写配置名称与模型名称'), 'error');
    try {
      setBusy('profile');
      if (form.id) {
        await api(`/models/${form.id}`, { method: 'PUT', body: form });
        notify(t('模型配置已更新'));
      } else {
        await api('/models', { method: 'POST', body: form });
        notify(t('模型已添加'));
      }
      setForm(EMPTY_FORM);
      setFormOpen(false);
      await load();
      onSaved?.();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const removeProfile = async (p) => {
    if (!window.confirm(t('删除「{name}」？使用它的模块会自动回退到默认模型。', { name: p.name }))) return;
    try {
      await api(`/models/${p.id}`, { method: 'DELETE' });
      notify(t('已删除'));
      await load();
      onSaved?.();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const testOne = async (p) => {
    try {
      setBusy(`test-${p.id}`);
      const res = await api(`/models/${p.id}/test`, { method: 'POST' });
      setTests((prev) => ({ ...prev, [p.id]: { ok: true, text: t('连通正常 · {latency} ms · “{reply}”', { latency: res.latency, reply: res.reply }) } }));
    } catch (e) {
      setTests((prev) => ({ ...prev, [p.id]: { ok: false, text: e.message } }));
    } finally {
      setBusy('');
    }
  };

  const saveFlow = async () => {
    try {
      setBusy('flow');
      await api('/models/settings/flow', {
        method: 'PUT',
        body: { mode, defaultProfileId: defaultId, modules: mapping },
      });
      notify(t('调用策略已保存'));
      await load();
      onSaved?.();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <Modal
      open={open}
      title={t('模型设置')}
      onClose={onClose}
      footer={
        <>
          <Btn variant="primary" loading={busy === 'flow'} onClick={saveFlow} disabled={!profiles.length}>
            {t('保存调用策略')}
          </Btn>
          <Btn variant="ghost" onClick={onClose}>{t('关闭')}</Btn>
          <span className="dim small">{t('密钥只保存在本机数据库，接口返回时会打码')}</span>
        </>
      }
    >
      {loading && <Loading text={t('读取模型配置…')} />}

      {!loading && data && (
        <div>
          <div className="quote" style={{ marginBottom: 18 }}>
            {data.ai.note}
            {data.envFallback && !profiles.length && ` ${t('也可以继续使用环境变量中的模型。')}`}
          </div>

          {data.preview && (
            <div className="panel tight" style={{ borderColor: 'rgba(245,184,97,0.3)', background: 'rgba(245,184,97,0.06)', marginBottom: 14 }}>
              <div className="small" style={{ color: 'var(--amber)', lineHeight: 1.7 }}>
                {t('在线预览不保存模型配置与 API Key；请下载桌面版使用大模型功能。')}
              </div>
            </div>
          )}

          <div className="settings-block">
            <div className="settings-label">{t('已配置模型')}</div>
            {profiles.length ? (
              <div className="model-list">
                {profiles.map((p) => (
                  <div key={p.id} className="model-item">
                    <div style={{ minWidth: 0 }}>
                      <div className="model-name">
                        {p.name}
                        {defaultId === p.id && <Pill tone="accent" >{t('默认')}</Pill>}
                      </div>
                      <div className="model-meta">
                        {p.provider === 'anthropic' ? 'Anthropic' : 'OpenAI'} · {p.model} · {p.baseUrl.replace(/^https?:\/\//, '')} · {p.hasKey ? p.keyMask : t('无密钥')}
                      </div>
                      {tests[p.id] && (
                        <div className="small" style={{ color: tests[p.id].ok ? 'var(--ok)' : 'var(--danger)', marginTop: 4 }}>
                          {tests[p.id].text}
                        </div>
                      )}
                    </div>
                    <div className="model-actions">
                      <Btn size="sm" variant="ghost" loading={busy === `test-${p.id}`} onClick={() => testOne(p)}>{t('测试')}</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => startEdit(p)}>{t('编辑')}</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => removeProfile(p)}>{t('删除')}</Btn>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty" style={{ padding: '20px 12px' }}>
                <div className="empty-title">{t('还没有配置模型')}</div>
                <p className="empty-desc">
                  {t('不配置时使用本地规则引擎，结果可复现、可离线运行。填写 OpenAI 兼容或 Anthropic 接口即可切换为大模型。')}
                </p>
              </div>
            )}
            <Btn size="sm" className="mt-12" disabled={data.preview} onClick={() => { setForm(EMPTY_FORM); setFormOpen((v) => !v); }}>
              {formOpen ? t('收起表单') : t('添加模型')}
            </Btn>
          </div>

          {formOpen && (
            <div className="settings-block" style={{ border: '1px solid var(--rule)', borderRadius: 12, padding: 14 }}>
              <div className="settings-label">{form.id ? t('编辑模型') : t('新增模型')}</div>
              <Field
                label={t('接口协议')}
                hint={form.provider === 'anthropic'
                  ? t('Anthropic Messages API，适用于 Claude 官方接口或兼容代理')
                  : t('OpenAI 兼容的 /chat/completions 接口')}
              >
                <select value={form.provider} onChange={(e) => changeProvider(e.target.value)}>
                  <option value="openai">{t('OpenAI 兼容')}</option>
                  <option value="anthropic">{t('Anthropic（Claude）')}</option>
                </select>
              </Field>
              <div className="form-grid">
                <Field label={t('配置名称')} hint={t('例如：实验室 DeepSeek、个人 GPT')}>
                  <input type="text" value={form.name} placeholder={t('给这个模型起个名字')}
                    onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </Field>
                <Field label={t('模型名称')} hint={t('接口要求的 model 字段，区分大小写')}>
                  <input type="text" value={form.model}
                    placeholder={form.provider === 'anthropic' ? 'claude-sonnet-4-5' : 'deepseek-chat / gpt-4o-mini'}
                    onChange={(e) => setForm({ ...form, model: e.target.value })} />
                </Field>
              </div>
              <Field
                label="Base URL"
                hint={form.provider === 'anthropic'
                  ? t('填到 /v1 即可，例如 https://api.anthropic.com/v1')
                  : t('需包含版本路径，例如 https://api.openai.com/v1')}
              >
                <input type="text" value={form.baseUrl}
                  placeholder={form.provider === 'anthropic' ? ANTHROPIC_BASE : OPENAI_BASE}
                  onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
              </Field>
              <Field label="API Key" hint={form.id ? t('留空表示保持原密钥不变') : t('本地服务（如 Ollama）可留空')}>
                <input type="password" value={form.apiKey}
                  placeholder={form.id ? t('••••••（不修改）') : (form.provider === 'anthropic' ? 'sk-ant-…' : 'sk-…')}
                  onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
              </Field>
              <div className="row mt-8">
                <Btn variant="primary" size="sm" loading={busy === 'profile'} onClick={saveProfile}>
                  {form.id ? t('保存修改') : t('添加模型')}
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => { setFormOpen(false); setForm(EMPTY_FORM); }}>{t('取消')}</Btn>
              </div>
            </div>
          )}

          <div className="settings-block">
            <div className="settings-label">{t('调用策略')}</div>
            <div className="mode-choice">
              <button type="button" className="mode-card" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>
                <strong>{t('全部模块使用同一模型')}</strong>
                <span>{t('配置一个模型，所有生成步骤都用它')}</span>
              </button>
              <button type="button" className="mode-card" aria-pressed={mode === 'per_module'} onClick={() => setMode('per_module')}>
                <strong>{t('按模块分别选择')}</strong>
                <span>{t('学习、选题、实验、写作各用不同模型')}</span>
              </button>
            </div>

            <div className="map-row" style={{ marginTop: 14 }}>
              <span className="small muted">{t('默认模型')}</span>
              <select
                value={defaultId || ''}
                onChange={(e) => setDefaultId(Number(e.target.value))}
                disabled={!profiles.length}
              >
                {profiles.length ? profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.model}</option>
                )) : <option value="">{t('尚未配置')}</option>}
              </select>
            </div>

            {mode === 'per_module' && (
              <div style={{ marginTop: 14 }}>
                {modules.map((m) => (
                  <div key={m.key} className="map-row">
                    <span className="small muted">{m.label}</span>
                    <select
                      value={mapping[m.key] || ''}
                      onChange={(e) => setMapping({ ...mapping, [m.key]: e.target.value ? Number(e.target.value) : '' })}
                      disabled={!profiles.length}
                    >
                      <option value="">{t('跟随默认模型')}</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} · {p.model}</option>
                      ))}
                    </select>
                  </div>
                ))}
                <div className="dim small">{t('未单独指定的模块会自动使用默认模型。')}</div>
              </div>
            )}
          </div>

          {data.effective && (
            <div className="settings-block" style={{ marginBottom: 0 }}>
              <div className="settings-label">{t('当前生效')}</div>
              <div className="model-meta">
                {modules.map((m) => {
                  const eff = data.effective[m.key];
                  return (
                    <div key={m.key}>
                      {t('{label}：{model}', {
                        label: m.label,
                        model: eff ? `${eff.name} · ${eff.model}` : t('本地规则引擎'),
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
