import { translate } from '../core/i18n';
import type { Locale } from '../core/types';

interface BroadcastHeaderProps {
  locale: Locale;
  activeTab: 'draft' | 'scouting';
  dataKind: string | null;
  loading: boolean;
  onTabChange: (tab: 'draft' | 'scouting') => void;
  onToggleLocale: () => void;
  onLoadDemo: () => void;
  onOpenSettings: () => void;
}

export function BroadcastHeader({
  locale,
  activeTab,
  dataKind,
  loading,
  onTabChange,
  onToggleLocale,
  onLoadDemo,
  onOpenSettings,
}: BroadcastHeaderProps) {
  const t = (k: string) => translate(locale, k);

  return (
    <header className="bcast-header">
      <div className="header-left">
        <div className="brand">
          <svg viewBox="0 0 36 36" width="30" height="30" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="7" fill="#111a27" stroke="#c8a252" strokeWidth="1.5" />
            <path
              d="M11 25V11h14M11 18h10"
              fill="none"
              stroke="#ebd28d"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="25" cy="25" r="2.2" fill="#4ea1ff" />
          </svg>
          <h1 className="brand-title">{t('app.brand')}</h1>
        </div>

        <nav className="nav-tabs" role="tablist" aria-label={t('nav.viewsLabel')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'draft'}
            className={`nav-tab ${activeTab === 'draft' ? 'active' : ''}`}
            onClick={() => onTabChange('draft')}
          >
            {t('nav.draftTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'scouting'}
            className={`nav-tab ${activeTab === 'scouting' ? 'active' : ''}`}
            onClick={() => onTabChange('scouting')}
          >
            {t('nav.scoutingTab')}
          </button>
        </nav>
      </div>

      <div className="header-right">
        <span className={`data-pill ${dataKind === 'grid' ? 'real' : ''}`}>
          {loading ? t('app.loading') : dataKind === 'grid' ? t('badge.grid') : t('badge.sample')}
        </span>
        <button
          type="button"
          className="btn btn-ghost lang-toggle"
          onClick={onToggleLocale}
          aria-label={t('nav.langToggle')}
        >
          <span className={locale === 'en' ? 'active-lang' : 'dim-lang'}>EN</span>
          <span className="dim-lang">/</span>
          <span className={locale === 'zh' ? 'active-lang' : 'dim-lang'}>中文</span>
        </button>
        <button type="button" className="btn btn-ghost" onClick={onOpenSettings}>
          ⚙ {t('nav.aiSettings')}
        </button>
        <button type="button" className="btn btn-gold" onClick={onLoadDemo}>
          {t('nav.demo')}
        </button>
      </div>
    </header>
  );
}
