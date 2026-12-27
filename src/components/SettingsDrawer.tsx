import { useEffect, useState } from 'react';
import { translate } from '../core/i18n';
import {
  clearConfig,
  DEFAULT_PRESET,
  getConfig,
  isConfigured,
  PRESET_ORDER,
  PRESETS,
  setConfig,
} from '../core/llm';
import type { LLMConfig, LLMPresetKey, LLMStorageMode, Locale } from '../core/types';

interface SettingsDrawerProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
  onConfigChanged: (cfg: LLMConfig | null) => void;
  onToast: (msg: string) => void;
}

export function SettingsDrawer({
  open,
  locale,
  onClose,
  onConfigChanged,
  onToast,
}: SettingsDrawerProps) {
  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);

  const [preset, setPreset] = useState<LLMPresetKey>(DEFAULT_PRESET);
  const [baseUrl, setBaseUrl] = useState(PRESETS[DEFAULT_PRESET].baseUrl);
  const [model, setModel] = useState(PRESETS[DEFAULT_PRESET].model);
  const [apiKey, setApiKey] = useState('');
  const [storage, setStorage] = useState<LLMStorageMode>('session');

  useEffect(() => {
    if (!open) return;
    const saved = getConfig();
    if (saved) {
      setPreset(saved.preset);
      setBaseUrl(saved.baseUrl);
      setModel(saved.model);
      setApiKey(saved.apiKey);
      setStorage(saved.storage);
    } else {
      setPreset(DEFAULT_PRESET);
      setBaseUrl(PRESETS[DEFAULT_PRESET].baseUrl);
      setModel(PRESETS[DEFAULT_PRESET].model);
      setApiKey('');
      setStorage('session');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const savedCfg = getConfig();
  const configured = isConfigured(savedCfg);

  const handlePresetChange = (next: LLMPresetKey) => {
    setPreset(next);
    if (next !== 'custom') {
      setBaseUrl(PRESETS[next].baseUrl);
      setModel(PRESETS[next].model);
    }
  };

  const handleSave = () => {
    try {
      const saved = setConfig({ preset, baseUrl, apiKey, model, storage }, locale);
      onConfigChanged(saved);
      const scope = t(saved.storage === 'session' ? 'llm.scopeSession' : 'llm.scopeLocal');
      onToast(isConfigured(saved) ? t('toast.settingsSaved', { scope }) : t('toast.settingsIncomplete'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClear = () => {
    clearConfig();
    setApiKey('');
    setPreset(DEFAULT_PRESET);
    setBaseUrl(PRESETS[DEFAULT_PRESET].baseUrl);
    setModel(PRESETS[DEFAULT_PRESET].model);
    setStorage('session');
    onConfigChanged(null);
    onToast(t('toast.settingsCleared'));
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('settings.title')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="panel-head">
          <h3 className="panel-title">{t('settings.title')}</h3>
          <button type="button" className="btn btn-xs btn-ghost" onClick={onClose}>
            {t('settings.close')}
          </button>
        </div>

        <div className="drawer-body">
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            {t('settings.note')}
          </p>

          <label className="drawer-field">
            <span>{t('settings.preset')}</span>
            <select
              className="field-select"
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value as LLMPresetKey)}
            >
              {PRESET_ORDER.map((key) => (
                <option key={key} value={key}>
                  {t(`llm.preset.${key}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="drawer-field">
            <span>{t('settings.baseUrl')}</span>
            <input
              type="text"
              className="field-input"
              value={baseUrl}
              placeholder={t('settings.baseUrlPh')}
              spellCheck={false}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </label>

          <label className="drawer-field">
            <span>{t('settings.model')}</span>
            <input
              type="text"
              className="field-input"
              value={model}
              placeholder={t('settings.modelPh')}
              spellCheck={false}
              onChange={(e) => setModel(e.target.value)}
            />
          </label>

          <label className="drawer-field">
            <span>{t('settings.apiKey')}</span>
            <input
              type="password"
              className="field-input"
              value={apiKey}
              placeholder={t('settings.apiKeyPh')}
              spellCheck={false}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>

          <div className="drawer-field">
            <span>{t('settings.storage')}</span>
            <div className="storage-radios">
              <label className="storage-radio">
                <input
                  type="radio"
                  name="llm-storage"
                  checked={storage === 'session'}
                  onChange={() => setStorage('session')}
                />
                <span>{t('settings.storageSession')}</span>
              </label>
              <label className="storage-radio">
                <input
                  type="radio"
                  name="llm-storage"
                  checked={storage === 'local'}
                  onChange={() => setStorage('local')}
                />
                <span>{t('settings.storageLocal')}</span>
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-gold" onClick={handleSave}>
              {t('settings.save')}
            </button>
            <button type="button" className="btn btn-danger" onClick={handleClear}>
              {t('settings.clear')}
            </button>
          </div>

          <div style={{ fontSize: 11.5, color: configured ? 'var(--gold)' : 'var(--text-muted)' }}>
            {configured && savedCfg
              ? t('llm.statusSaved', {
                  scope: t(savedCfg.storage === 'session' ? 'llm.scopeSession' : 'llm.scopeLocal'),
                  preset: t(`llm.preset.${savedCfg.preset}`),
                  model: savedCfg.model,
                })
              : t('llm.statusNone')}
          </div>
        </div>
      </div>
    </div>
  );
}
