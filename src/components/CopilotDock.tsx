import { useState } from 'react';
import { championDisplayName, translate } from '../core/i18n';
import { renderSafeMarkdown } from '../core/markdown';
import type { Champion, CopilotAdvice, Locale, Side, TeamInfo } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface CopilotDockProps {
  locale: Locale;
  advice: CopilotAdvice | null;
  teams: TeamInfo[];
  opponentId: string;
  ourSide: Side;
  champById: Record<string, Champion>;
  canLock: boolean;
  llmConfigured: boolean;
  llmLoading: boolean;
  llmMarkdown: string;
  onChangeOpponent: (id: string) => void;
  onChangeOurSide: (side: Side) => void;
  onLockChampion: (championId: string) => void;
  onNarrate: () => void;
}

export function CopilotDock({
  locale,
  advice,
  teams,
  opponentId,
  ourSide,
  champById,
  canLock,
  llmConfigured,
  llmLoading,
  llmMarkdown,
  onChangeOpponent,
  onChangeOurSide,
  onLockChampion,
  onNarrate,
}: CopilotDockProps) {
  const [expanded, setExpanded] = useState(true);
  const t = (k: string, p?: Record<string, string | number>) => translate(locale, k, p);

  const kindLabel = (kind: 'pick' | 'ban' | 'watch') => t(`kind.${kind}`);

  return (
    <section className="panel copilot-dock">
      <div className="copilot-head">
        <h3 className="panel-title">{t('copilot.title')}</h3>
        <div className="copilot-controls">
          <label>
            <span>{t('copilot.weAre')}</span>
            <select
              className="field-select"
              value={ourSide}
              onChange={(e) => onChangeOurSide(e.target.value as Side)}
            >
              <option value="B">{t('copilot.blueSide')}</option>
              <option value="R">{t('copilot.redSide')}</option>
            </select>
          </label>
          <label>
            <span>{t('copilot.opponent')}</span>
            <select
              className="field-select"
              value={opponentId}
              onChange={(e) => onChangeOpponent(e.target.value)}
            >
              <option value="">{t('copilot.noneOpp')}</option>
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name} ({tm.tag})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            disabled={!llmConfigured || llmLoading || !advice}
            title={llmConfigured ? t('llm.hintOn') : t('llm.hintOff')}
            onClick={onNarrate}
          >
            ✦ {llmLoading ? t('llm.asking') : t('llm.narrateBtn')}
          </button>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? t('copilot.collapse') : t('copilot.expand')}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="copilot-body">
          {!advice ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 12 }}>{t('copilot.standby')}</p>
          ) : advice.recommendations.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 12 }}>{t('copilot.complete')}</p>
          ) : (
            <div className="copilot-recs-row">
              {advice.recommendations.map((rec, idx) => {
                const name = championDisplayName(champById, rec.champion, locale);
                const actionable = canLock && (rec.kind === 'pick' || rec.kind === 'ban');
                return (
                  <div key={rec.champion} className={`rec-card ${rec.kind}`}>
                    <div className="rec-top">
                      <ChampAvatar champion={champById[rec.champion]} label={name} size={30} />
                      <div className="rec-meta">
                        <div className="rec-name-line">
                          <span style={{ color: 'var(--gold)', fontWeight: 800, fontSize: 11 }}>#{idx + 1}</span>
                          <span className="rec-name" title={name}>
                            {name}
                          </span>
                          <span className={`kind-chip ${rec.kind}`}>{kindLabel(rec.kind)}</span>
                        </div>
                        {rec.compTag && <span className="comp-tag-chip">{rec.compTag}</span>}
                      </div>
                    </div>
                    <p className="rec-reason" title={rec.reason}>
                      {rec.reason}
                    </p>
                    {actionable && (
                      <button
                        type="button"
                        className="btn btn-xs btn-gold rec-lock-btn"
                        onClick={() => onLockChampion(rec.champion)}
                      >
                        {t('copilot.lockBtn', { kind: kindLabel(rec.kind) })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {advice && advice.warnings.length > 0 && (
            <div className="copilot-warnings" aria-live="polite">
              {advice.warnings.map((w, i) => (
                <div key={i} className="warning-pill">
                  ⚠ {w}
                </div>
              ))}
            </div>
          )}

          {llmMarkdown && (
            <div
              className="md-output"
              dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(llmMarkdown) }}
            />
          )}
        </div>
      )}
    </section>
  );
}
