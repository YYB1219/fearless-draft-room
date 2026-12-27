import { useEffect, useRef, useState } from 'react';
import { ROLES } from '../core/draft';
import { championDisplayName, roleLabel, roleShortLabel, translate } from '../core/i18n';
import type { Champion, DraftStep, Locale, ResolvedPickRole, Role, Side } from '../core/types';
import { ChampAvatar } from './ChampAvatar';

interface TeamPanelProps {
  side: Side;
  teamName: string;
  bans: string[];
  resolvedPicks: ResolvedPickRole[];
  isWinner: boolean;
  isActiveTurn: boolean;
  nextStep: DraftStep | null;
  lastLockedKey: string | null;
  champById: Record<string, Champion>;
  locale: Locale;
  onToggleWin: () => void;
  onChangePickRole: (championId: string, role: Role | null) => void;
}

export function TeamPanel({
  side,
  teamName,
  bans,
  resolvedPicks,
  isWinner,
  isActiveTurn,
  nextStep,
  lastLockedKey,
  champById,
  locale,
  onToggleWin,
  onChangePickRole,
}: TeamPanelProps) {
  const [openMenuChamp, setOpenMenuChamp] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenuChamp) return;
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpenMenuChamp(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openMenuChamp]);

  const t = (k: string) => translate(locale, k);
  const sideCls = side === 'B' ? 'blue' : 'red';
  const prefix = side === 'B' ? 'B' : 'R';

  const renderBanSlot = (idx: number) => {
    const cid = bans[idx];
    const isNext = Boolean(nextStep && nextStep.side === side && nextStep.type === 'ban' && nextStep.slotIndex === idx);
    const anim = lastLockedKey === `${side}-ban-${idx}` ? 'slot-just-locked' : '';
    if (!cid) {
      return (
        <div key={`ban-${idx}`} className={`draft-slot ban-slot empty ${isNext ? 'next-slot' : ''}`}>
          <span className="slot-order">
            {prefix}
            {idx + 1}
          </span>
          <span className="slot-name">{t('slot.banEmpty')}</span>
        </div>
      );
    }
    const name = championDisplayName(champById, cid, locale);
    return (
      <div key={`ban-${idx}`} className={`draft-slot ban-slot ${anim}`}>
        <span className="slot-order">
          {prefix}
          {idx + 1}
        </span>
        <ChampAvatar champion={champById[cid]} label={name} size={22} />
        <span className="slot-name">{name}</span>
      </div>
    );
  };

  const renderPickSlot = (idx: number) => {
    const entry = resolvedPicks[idx];
    const isNext = Boolean(nextStep && nextStep.side === side && nextStep.type === 'pick' && nextStep.slotIndex === idx);
    const anim = lastLockedKey === `${side}-pick-${idx}` ? 'slot-just-locked' : '';
    if (!entry) {
      return (
        <div key={`pick-${idx}`} className={`draft-slot empty ${isNext ? 'next-slot' : ''}`}>
          <span className="slot-order">P{idx + 1}</span>
          <span className="slot-name">{t('slot.pickEmpty')}</span>
        </div>
      );
    }
    const name = championDisplayName(champById, entry.championId, locale);
    const menuOpen = openMenuChamp === entry.championId;

    return (
      <div key={`pick-${idx}`} className={`draft-slot pick-filled ${anim}`}>
        <span className="slot-order">P{idx + 1}</span>
        <ChampAvatar champion={champById[entry.championId]} label={name} size={28} />
        <span className="slot-name" title={name}>
          {name}
        </span>

        <div className="role-pill-wrap">
          {entry.isFlex && <span className="flex-tag">{t('draft.flexBadge')}</span>}
          {entry.role && (
            <button
              type="button"
              className={`role-badge-btn ${entry.isManual ? 'manual' : ''}`}
              title={t('draft.roleSwitchTitle')}
              aria-expanded={menuOpen}
              onClick={() => setOpenMenuChamp(menuOpen ? null : entry.championId)}
            >
              {roleShortLabel(locale, entry.role)}
            </button>
          )}
          {menuOpen && (
            <div className="role-popover" role="menu">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="menuitem"
                  className={`role-pop-item ${entry.role === r ? 'active' : ''}`}
                  onClick={() => {
                    onChangePickRole(entry.championId, r);
                    setOpenMenuChamp(null);
                  }}
                >
                  {roleLabel(locale, r)}
                  {entry.possibleRoles.includes(r) ? ' ·' : ''}
                </button>
              ))}
              {entry.isManual && (
                <button
                  type="button"
                  role="menuitem"
                  className="role-pop-item"
                  onClick={() => {
                    onChangePickRole(entry.championId, null);
                    setOpenMenuChamp(null);
                  }}
                >
                  ↺ {t('draft.autoRole')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside ref={panelRef} className={`team-panel ${sideCls} ${isActiveTurn ? 'active-turn' : ''}`}>
      <div className="team-head">
        <h2 className="team-name" title={teamName}>
          {teamName}
        </h2>
        <button
          type="button"
          className={`btn btn-ghost win-toggle ${isWinner ? 'won' : ''}`}
          onClick={onToggleWin}
        >
          {isWinner ? t('draft.wonDone') : t('draft.wonBtn')}
        </button>
      </div>

      <div className="slot-group-label">
        <span>{t('draft.ban1Group')}</span>
        <span>{t('draft.bans')}</span>
      </div>
      <div className="slots-stack">
        {[0, 1, 2].map(renderBanSlot)}
        <div className="slot-divider" />
        {[3, 4].map(renderBanSlot)}
      </div>

      <div className="slot-group-label" style={{ marginTop: 6 }}>
        <span>{t('draft.pick1Group')}</span>
        <span>{t('draft.picks')}</span>
      </div>
      <div className="slots-stack">
        {[0, 1, 2].map(renderPickSlot)}
        <div className="slot-divider" />
        {[3, 4].map(renderPickSlot)}
      </div>
    </aside>
  );
}
