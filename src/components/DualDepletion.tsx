import { ROLES } from '../core/draft';
import { championDisplayName, roleLabel, translate } from '../core/i18n';
import { teamById } from '../core/scouting';
import type { Champion, DualDepletionResult, Locale, ScoutingData, SideDepletion } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface DualDepletionProps {
  locale: Locale;
  depletion: DualDepletionResult;
  scouting: ScoutingData | null;
  champById: Record<string, Champion>;
}

export function DualDepletion({ locale, depletion, scouting, champById }: DualDepletionProps) {
  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);

  const renderSide = (sideCls: 'blue' | 'red', data: SideDepletion) => {
    const tm = data.teamId ? teamById(scouting, data.teamId) : null;
    return (
      <div className="depl-side-col">
        <div className={`depl-side-head ${sideCls}`}>
          <span>{data.teamName}</span>
          <span>{sideCls === 'blue' ? t('copilot.blueSide') : t('copilot.redSide')}</span>
        </div>

        {!data.hasProfile ? (
          <p style={{ margin: '4px 0', color: 'var(--text-muted)', fontSize: 12 }}>
            {t('depl.noProfile', { team: data.teamName })}
          </p>
        ) : (
          ROLES.map((role) => {
            const r = data.roles[role];
            if (!r || r.total === 0) return null;
            const player = tm?.players?.[role];
            return (
              <div key={role} className={`depl-role-row ${r.alert ? 'alert' : ''}`}>
                <div className="depl-role-head">
                  <strong>{roleLabel(locale, role)}</strong>
                  {player && <span className="depl-player">{player}</span>}
                  <span className="depl-left">{t('depl.left', { left: r.remaining, total: r.total })}</span>
                  {r.alert && <span className="depl-dry-badge">{t('depl.dry')}</span>}
                </div>
                <div className="depl-chips">
                  {r.champions.map((c) => {
                    const name = championDisplayName(champById, c.champion, locale);
                    const statusLabel = c.reason ? t(`depl.status.${c.reason}`) : '';
                    return (
                      <span
                        key={c.champion}
                        className={`depl-chip ${c.available ? '' : 'gone'} ${c.reason || ''}`}
                        title={statusLabel ? `${name} (${statusLabel})` : name}
                      >
                        <ChampAvatar champion={champById[c.champion]} label={name} size={18} />
                        <span>{name}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="panel-title">{t('depl.title')}</h3>
      </div>
      <div className="panel-body">
        <div className="dual-depl-grid">
          {renderSide('blue', depletion.blue)}
          {renderSide('red', depletion.red)}
        </div>
      </div>
    </section>
  );
}
