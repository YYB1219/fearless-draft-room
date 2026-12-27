import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BroadcastHeader } from './components/BroadcastHeader';
import { ChampionPool } from './components/ChampionPool';
import { CompositionRadar } from './components/CompositionRadar';
import { CopilotDock } from './components/CopilotDock';
import { DualDepletion } from './components/DualDepletion';
import { MatchupStrip } from './components/MatchupStrip';
import { ScoutingView } from './components/ScoutingView';
import { SeriesSummary } from './components/SeriesSummary';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ShowcaseHero } from './components/ShowcaseHero';
import { TeamPanel } from './components/TeamPanel';
import { draftBalanceEstimate, dualPoolDepletion, teamComposition } from './core/comp';
import { advise, summarizeAdvice } from './core/copilot';
import {
  activeGame,
  advanceGame,
  applyAction,
  blueTeamName,
  cloneSeries,
  createSeries,
  DraftError,
  gameBlueTeamId,
  gameBreakdown,
  gameRedTeamId,
  isViewingHistory,
  nextAction,
  redTeamName,
  resetGame,
  resolveSideRoles,
  resolveTeamId,
  restoreSeries,
  serializeSeries,
  setPickRole,
  setViewingGame,
  setWinner,
  swapSides,
  undo,
} from './core/draft';
import { championDisplayName, loadSavedLocale, saveLocale, translate } from './core/i18n';
import { getConfig, isConfigured, narrate } from './core/llm';
import { championStatsOf, teamById } from './core/scouting';
import type {
  Champion,
  DemoSeriesData,
  LLMConfig,
  Locale,
  Role,
  ScoutingData,
  SerializedSeries,
  SeriesFormat,
  SeriesState,
  Side,
} from './core/types';

const SERIES_STORAGE_KEY = 'fdr.series.v2';
const LEGACY_STORAGE_KEY = 'fdr.series.v1';
const PRELOAD_G3_ACTIONS = 12;

type DemoQueueItem =
  | { kind: 'action'; champion: string }
  | { kind: 'winner'; side: 'blue' | 'red' }
  | { kind: 'advance' };

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return (await res.json()) as T;
}

function copyTextWithFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function buildDemoPreloadSeries(demo: DemoSeriesData, scouting: ScoutingData): SeriesState | null {
  try {
    const blueId = resolveTeamId(scouting, demo.meta.blueName);
    const redId = resolveTeamId(scouting, demo.meta.redName);
    const blueName = (blueId && teamById(scouting, blueId)?.name) || demo.meta.blueName;
    const redName = (redId && teamById(scouting, redId)?.name) || demo.meta.redName;

    const s = createSeries({
      format: demo.format,
      blueName,
      redName,
      blueTeamId: blueId,
      redTeamId: redId,
      patch: demo.patch || '',
      championStats: championStatsOf(scouting),
    });

    for (let gi = 0; gi < 2; gi++) {
      for (const a of demo.games[gi].actions) applyAction(s, a.champion);
      setWinner(s, demo.games[gi].winner, gi);
      if (!advanceGame(s)) return null;
    }
    for (const a of demo.games[2].actions.slice(0, PRELOAD_G3_ACTIONS)) {
      applyAction(s, a.champion);
    }
    return s;
  } catch {
    return null;
  }
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadSavedLocale());
  const [activeTab, setActiveTab] = useState<'draft' | 'scouting'>('draft');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [champions, setChampions] = useState<Champion[]>([]);
  const [scouting, setScouting] = useState<ScoutingData | null>(null);
  const [demoData, setDemoData] = useState<DemoSeriesData | null>(null);
  const [series, setSeries] = useState<SeriesState | null>(null);

  // Setup controls
  const [setupFormat, setSetupFormat] = useState<SeriesFormat>('BO5');
  const [setupBlueId, setSetupBlueId] = useState('');
  const [setupRedId, setSetupRedId] = useState('');
  const [setupPatch, setSetupPatch] = useState('16.23');

  // Copilot & Scouting controls
  const [ourSide, setOurSide] = useState<Side>('B');
  const [copilotOppId, setCopilotOppId] = useState('');
  const [scoutTeamId, setScoutTeamId] = useState('');

  // UI chrome state
  const [balanceAuditOpen, setBalanceAuditOpen] = useState(false);
  const [preloadNoticeVisible, setPreloadNoticeVisible] = useState(false);
  const [lastLockedKey, setLastLockedKey] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [llmCfg, setLlmCfg] = useState<LLMConfig | null>(() => getConfig());

  // LLM narration outputs
  const [copilotLlmLoading, setCopilotLlmLoading] = useState(false);
  const [copilotLlmMd, setCopilotLlmMd] = useState('');
  const [briefLlmLoading, setBriefLlmLoading] = useState(false);
  const [briefLlmMd, setBriefLlmMd] = useState('');
  const copilotSeqRef = useRef(0);
  const briefSeqRef = useRef(0);

  // Demo playback
  const [demoQueue, setDemoQueue] = useState<DemoQueueItem[]>([]);
  const [demoPlaying, setDemoPlaying] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3800);
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale],
  );

  // Derived champion lookup maps
  const { champById, championIds, rolesOf } = useMemo(() => {
    const byId: Record<string, Champion> = {};
    const ids: string[] = [];
    const rMap: Record<string, Role[]> = {};
    for (const c of champions) {
      byId[c.id] = c;
      ids.push(c.id);
      rMap[c.id] = c.roles;
    }
    return { champById: byId, championIds: ids, rolesOf: rMap };
  }, [champions]);

  const nameOf = useCallback((id: string) => championDisplayName(champById, id, locale), [champById, locale]);

  useEffect(() => {
    document.title = t('app.title');
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  }, [locale, t]);

  // Initial data load
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchJson<{ champions: Champion[] }>('data/champions.json'),
      fetchJson<ScoutingData>('data/scouting.json').catch(() =>
        fetchJson<ScoutingData>('data/scouting.sample.json'),
      ),
      fetchJson<DemoSeriesData>('data/demo_series.json').catch(() => null),
    ])
      .then(([champJson, scoutJson, demoJson]) => {
        if (cancelled) return;
        setChampions(champJson.champions);
        setScouting(scoutJson);
        setDemoData(demoJson);

        const defaultBlue =
          resolveTeamId(scoutJson, 'Cloud9 Kia') || scoutJson.teams[0]?.id || '';
        const defaultRed =
          resolveTeamId(scoutJson, 'Gen.G Esports') || scoutJson.teams[1]?.id || defaultBlue;
        setScoutTeamId(defaultRed);

        // Attempt sessionStorage restore (v2 first, then v1)
        let restored: SeriesState | null = null;
        try {
          const raw = sessionStorage.getItem(SERIES_STORAGE_KEY) || sessionStorage.getItem(LEGACY_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as { series?: SerializedSeries } | SerializedSeries;
            const snap = 'series' in parsed && parsed.series ? parsed.series : (parsed as SerializedSeries);
            restored = restoreSeries(snap, championStatsOf(scoutJson), scoutJson);
          }
        } catch {
          restored = null;
        }

        if (restored) {
          setSeries(restored);
          setSetupFormat(restored.format);
          setSetupBlueId(restored.teamIds[0] || defaultBlue);
          setSetupRedId(restored.teamIds[1] || defaultRed);
          setSetupPatch(restored.patch || '16.23');
          setCopilotOppId(restored.teamIds[1] || defaultRed);
        } else if (demoJson) {
          const preloaded = buildDemoPreloadSeries(demoJson, scoutJson);
          if (preloaded) {
            setSeries(preloaded);
            setSetupFormat(preloaded.format);
            setSetupBlueId(preloaded.teamIds[0] || defaultBlue);
            setSetupRedId(preloaded.teamIds[1] || defaultRed);
            setSetupPatch(preloaded.patch || '16.23');
            setCopilotOppId(preloaded.teamIds[1] || defaultRed);
            setPreloadNoticeVisible(true);
          }
        }

        if (!restored && !demoJson) {
          const bTm = teamById(scoutJson, defaultBlue);
          const rTm = teamById(scoutJson, defaultRed);
          const fresh = createSeries({
            format: 'BO3',
            blueName: bTm?.name || 'Blue',
            redName: rTm?.name || 'Red',
            blueTeamId: defaultBlue,
            redTeamId: defaultRed,
            patch: '16.23',
            championStats: championStatsOf(scoutJson),
          });
          setSeries(fresh);
          setSetupFormat('BO3');
          setSetupBlueId(defaultBlue);
          setSetupRedId(defaultRed);
          setCopilotOppId(defaultRed);
        }

        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist series to sessionStorage on every change
  useEffect(() => {
    if (!series) return;
    try {
      sessionStorage.setItem(SERIES_STORAGE_KEY, JSON.stringify({ series: serializeSeries(series) }));
    } catch {
      // ignore storage quota
    }
  }, [series]);

  const stopDemo = useCallback(() => {
    setDemoPlaying(false);
    setDemoQueue([]);
  }, []);

  const startFreshSeries = useCallback(
    (format: SeriesFormat, blueId: string, redId: string, patch: string) => {
      if (!scouting) return;
      stopDemo();
      setPreloadNoticeVisible(false);
      setCopilotLlmMd('');
      const bTm = teamById(scouting, blueId);
      const rTm = teamById(scouting, redId);
      const next = createSeries({
        format,
        blueName: bTm?.name || 'Blue',
        redName: rTm?.name || 'Red',
        blueTeamId: bTm?.id ?? null,
        redTeamId: rTm?.id ?? null,
        patch: patch.trim(),
        championStats: championStatsOf(scouting),
      });
      setSeries(next);
      setOurSide('B');
      setCopilotOppId(rTm?.id ?? '');
      setLastLockedKey(null);
    },
    [scouting, stopDemo],
  );

  // Clean matchup synchronization:
  // If Game 1 has 0 actions, changing setup selects updates the series immediately (zero desync!).
  // If draft is already underway, highlight "Apply new matchup" button instead of silently desyncing Copilot.
  const canApplySetupImmediately = Boolean(
    series && series.games.length === 1 && series.games[0].actions.length === 0 && !series.games[0].winner,
  );

  const hasPendingMatchupChange = Boolean(
    series &&
      !canApplySetupImmediately &&
      (series.format !== setupFormat ||
        (series.teamIds[0] || '') !== setupBlueId ||
        (series.teamIds[1] || '') !== setupRedId ||
        series.patch !== setupPatch.trim()),
  );

  const handleChangeSetupFormat = (f: SeriesFormat) => {
    setSetupFormat(f);
    if (canApplySetupImmediately) startFreshSeries(f, setupBlueId, setupRedId, setupPatch);
  };

  const handleChangeSetupBlue = (id: string) => {
    setSetupBlueId(id);
    if (canApplySetupImmediately) startFreshSeries(setupFormat, id, setupRedId, setupPatch);
  };

  const handleChangeSetupRed = (id: string) => {
    setSetupRedId(id);
    if (canApplySetupImmediately) startFreshSeries(setupFormat, setupBlueId, id, setupPatch);
  };

  const handleChangeSetupPatch = (p: string) => {
    setSetupPatch(p);
    if (canApplySetupImmediately && series) {
      const next = cloneSeries(series);
      next.patch = p.trim();
      setSeries(next);
    }
  };

  const handleLockChampion = useCallback(
    (championId: string) => {
      if (!series) return;
      stopDemo();
      const next = cloneSeries(series);
      try {
        const step = applyAction(next, championId, locale);
        setSeries(next);
        setLastLockedKey(`${step.side}-${step.type}-${step.slotIndex}`);
      } catch (err) {
        if (err instanceof DraftError && err.championId) {
          showToast(translate(locale, `err.${err.code}`, { champ: nameOf(err.championId) }));
        } else {
          showToast(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [series, stopDemo, locale, showToast, nameOf],
  );

  const handleUndo = () => {
    if (!series) return;
    stopDemo();
    const next = cloneSeries(series);
    undo(next);
    setSeries(next);
    setLastLockedKey(null);
  };

  const handleSwapSides = () => {
    if (!series) return;
    stopDemo();
    const next = cloneSeries(series);
    try {
      swapSides(next, locale);
      const flippedSide: Side = ourSide === 'B' ? 'R' : 'B';
      setSeries(next);
      setOurSide(flippedSide);
      showToast(
        t('toast.sidesSwapped', {
          side: t(flippedSide === 'B' ? 'copilot.blueSide' : 'copilot.redSide'),
        }),
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    }
  };

  const handleResetGame = () => {
    if (!series) return;
    stopDemo();
    const next = cloneSeries(series);
    resetGame(next);
    setSeries(next);
    setLastLockedKey(null);
  };

  const handleNextGame = () => {
    if (!series) return;
    const next = cloneSeries(series);
    if (advanceGame(next)) {
      setSeries(next);
      setLastLockedKey(null);
    } else {
      showToast(t('alert.seriesComplete'));
    }
  };

  const handleToggleWin = (side: 'blue' | 'red') => {
    if (!series) return;
    const next = cloneSeries(series);
    setWinner(next, side, next.viewingGame);
    setSeries(next);
  };

  const handleSelectGameTab = (idx: number) => {
    if (!series) return;
    const next = cloneSeries(series);
    setViewingGame(next, idx);
    setSeries(next);
  };

  const handleReturnToLive = () => {
    if (!series) return;
    const next = cloneSeries(series);
    setViewingGame(next, next.currentGame);
    setSeries(next);
  };

  const handleChangePickRole = (side: Side, championId: string, role: Role | null) => {
    if (!series) return;
    const next = cloneSeries(series);
    setPickRole(next, side, championId, role, rolesOf, next.viewingGame);
    setSeries(next);
  };

  // Demo playback controls
  const handleLoadDemo = () => {
    if (!demoData || !scouting) {
      showToast(t('demo.noData'));
      return;
    }
    stopDemo();
    const blueId = resolveTeamId(scouting, demoData.meta.blueName) || scouting.teams[0]?.id || '';
    const redId = resolveTeamId(scouting, demoData.meta.redName) || scouting.teams[1]?.id || '';
    setSetupFormat(demoData.format);
    setSetupBlueId(blueId);
    setSetupRedId(redId);
    setSetupPatch(demoData.patch || '16.23');
    startFreshSeries(demoData.format, blueId, redId, demoData.patch || '16.23');

    const queue: DemoQueueItem[] = [];
    demoData.games.forEach((g, gi) => {
      g.actions.forEach((a) => queue.push({ kind: 'action', champion: a.champion }));
      queue.push({ kind: 'winner', side: g.winner });
      if (gi < demoData.games.length - 1) queue.push({ kind: 'advance' });
    });
    setDemoQueue(queue);
    setActiveTab('draft');
  };

  const stepDemoOnce = useCallback(() => {
    setDemoQueue((prev) => {
      if (!prev.length) {
        setDemoPlaying(false);
        return prev;
      }
      const [head, ...rest] = prev;
      setSeries((cur) => {
        if (!cur) return cur;
        const next = cloneSeries(cur);
        try {
          if (head.kind === 'action') {
            const step = applyAction(next, head.champion, locale);
            setLastLockedKey(`${step.side}-${step.type}-${step.slotIndex}`);
          } else if (head.kind === 'winner') {
            setWinner(next, head.side, next.currentGame);
          } else if (head.kind === 'advance') {
            advanceGame(next);
          }
          return next;
        } catch (err) {
          setDemoPlaying(false);
          showToast(t('demo.stopped', { msg: err instanceof Error ? err.message : String(err) }));
          return cur;
        }
      });
      if (!rest.length) setDemoPlaying(false);
      return rest;
    });
  }, [locale, showToast, t]);

  useEffect(() => {
    if (!demoPlaying) return;
    const id = window.setInterval(stepDemoOnce, 850);
    return () => window.clearInterval(id);
  }, [demoPlaying, stepDemoOnce]);

  // Scouting -> Draft Room handoff CTA
  const handleDraftVsTeam = (targetTeamId: string) => {
    if (!scouting) return;
    const target = teamById(scouting, targetTeamId);
    if (!target) return;
    const blueId =
      setupBlueId && setupBlueId !== target.id
        ? setupBlueId
        : scouting.teams.find((tm) => tm.id !== target.id)?.id || setupBlueId;
    setSetupBlueId(blueId);
    setSetupRedId(target.id);
    startFreshSeries(setupFormat, blueId, target.id, setupPatch);
    setActiveTab('draft');
    showToast(t('toast.draftHandoff', { team: target.name }));
  };

  // Computed analytics for the viewed game
  const viewedGame = series ? activeGame(series) : null;
  const breakdown = useMemo(() => (viewedGame ? gameBreakdown(viewedGame) : null), [viewedGame]);
  const blueRoles = useMemo(
    () => (viewedGame ? resolveSideRoles(viewedGame, 'B', rolesOf) : []),
    [viewedGame, rolesOf],
  );
  const redRoles = useMemo(
    () => (viewedGame ? resolveSideRoles(viewedGame, 'R', rolesOf) : []),
    [viewedGame, rolesOf],
  );
  const blueComp = useMemo(
    () => teamComposition(champById, breakdown?.blue.picks || []),
    [champById, breakdown],
  );
  const redComp = useMemo(
    () => teamComposition(champById, breakdown?.red.picks || []),
    [champById, breakdown],
  );
  const balance = useMemo(
    () => (series ? draftBalanceEstimate(series, champById, scouting) : null),
    [series, champById, scouting],
  );
  const depletion = useMemo(() => {
    if (!series) return null;
    const oppSideKey = ourSide === 'B' ? 'red' : 'blue';
    const currentOppTeamId =
      oppSideKey === 'red'
        ? gameRedTeamId(series, activeGame(series))
        : gameBlueTeamId(series, activeGame(series));
    const override =
      copilotOppId && copilotOppId !== (currentOppTeamId || '')
        ? { side: oppSideKey as 'blue' | 'red', teamId: copilotOppId }
        : undefined;
    return dualPoolDepletion(scouting, series, override);
  }, [scouting, series, ourSide, copilotOppId]);

  const advice = useMemo(() => {
    if (!series || !scouting || !championIds.length) return null;
    return advise({
      series,
      scoutingData: scouting,
      opponentId: copilotOppId || null,
      ourSide,
      championIds,
      champById,
      rolesOf,
      nameOf,
      locale,
    });
  }, [series, scouting, championIds, copilotOppId, ourSide, champById, rolesOf, nameOf, locale]);

  const viewingHistory = series ? isViewingHistory(series) : false;
  const liveStep = series && !viewingHistory ? nextAction(series, series.currentGame) : null;

  const phaseHeadline = useMemo(() => {
    if (!series || !viewedGame) return '';
    const step = nextAction(series, series.viewingGame);
    if (!step) return t('phase.complete', { game: viewedGame.number });
    const team = step.side === 'B' ? blueTeamName(series) : redTeamName(series);
    const verb = step.type === 'ban' ? t('common.banVerb') : t('common.pickVerb');
    return t('phase.turn', { phase: t(`phase.${step.phase}`), team, verb });
  }, [series, viewedGame, t]);

  const handleNarrateCopilot = async () => {
    if (!series || !advice) return;
    const mySeq = ++copilotSeqRef.current;
    setCopilotLlmLoading(true);
    try {
      const md = await narrate(summarizeAdvice(series, advice, nameOf, locale), locale);
      if (mySeq === copilotSeqRef.current) setCopilotLlmMd(md);
    } catch (err) {
      if (mySeq === copilotSeqRef.current) {
        showToast(t('llm.failed', { msg: err instanceof Error ? err.message : String(err) }));
      }
    } finally {
      if (mySeq === copilotSeqRef.current) setCopilotLlmLoading(false);
    }
  };

  const handleNarrateBrief = async (plainBrief: string) => {
    const mySeq = ++briefSeqRef.current;
    setBriefLlmLoading(true);
    try {
      const md = await narrate(plainBrief, locale);
      if (mySeq === briefSeqRef.current) setBriefLlmMd(md);
    } catch (err) {
      if (mySeq === briefSeqRef.current) {
        showToast(t('llm.failed', { msg: err instanceof Error ? err.message : String(err) }));
      }
    } finally {
      if (mySeq === briefSeqRef.current) setBriefLlmLoading(false);
    }
  };

  const llmReady = isConfigured(llmCfg);

  return (
    <>
      <BroadcastHeader
        locale={locale}
        activeTab={activeTab}
        dataKind={scouting?.meta?.kind ?? null}
        loading={loading}
        onTabChange={setActiveTab}
        onToggleLocale={() => {
          const next: Locale = locale === 'zh' ? 'en' : 'zh';
          setLocale(next);
          saveLocale(next);
        }}
        onLoadDemo={handleLoadDemo}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="workspace">
        {loadError && (
          <div className="strip-banner" role="alert">
            {t('app.loadError', { msg: loadError })}
          </div>
        )}

        {activeTab === 'draft' && series && viewedGame && breakdown && balance && depletion && scouting && (
          <>
            <ShowcaseHero
              locale={locale}
              series={series}
              scouting={scouting}
              champById={champById}
              canLock={!viewingHistory && Boolean(liveStep)}
              onSelectChampion={handleLockChampion}
            />

            <MatchupStrip
              locale={locale}
              series={series}
              teams={scouting.teams}
              totalChampions={champions.length}
              setupFormat={setupFormat}
              setupBlueId={setupBlueId}
              setupRedId={setupRedId}
              setupPatch={setupPatch}
              hasPendingMatchupChange={hasPendingMatchupChange}
              preloadNoticeVisible={preloadNoticeVisible}
              demoActive={demoQueue.length > 0}
              demoPlaying={demoPlaying}
              onChangeFormat={handleChangeSetupFormat}
              onChangeBlue={handleChangeSetupBlue}
              onChangeRed={handleChangeSetupRed}
              onChangePatch={handleChangeSetupPatch}
              onStartNewSeries={() => startFreshSeries(setupFormat, setupBlueId, setupRedId, setupPatch)}
              onSelectGameTab={handleSelectGameTab}
              onReturnToLive={handleReturnToLive}
              onDismissPreload={() => setPreloadNoticeVisible(false)}
              onDemoStep={stepDemoOnce}
              onDemoTogglePlay={() => setDemoPlaying((p) => !p)}
            />

            <section className="broadcast-stage">
              <TeamPanel
                side="B"
                teamName={blueTeamName(series)}
                bans={breakdown.blue.bans}
                resolvedPicks={blueRoles}
                isWinner={viewedGame.winner === 'blue'}
                isActiveTurn={Boolean(liveStep && liveStep.side === 'B')}
                nextStep={liveStep}
                lastLockedKey={lastLockedKey}
                champById={champById}
                locale={locale}
                onToggleWin={() => handleToggleWin('blue')}
                onChangePickRole={(cid, r) => handleChangePickRole('B', cid, r)}
              />

              <div className="center-col">
                <section className="panel phase-balance-bar">
                  <div className="phase-top">
                    <div className="phase-pill" aria-live="polite">
                      <span>{phaseHeadline}</span>
                      <span className="phase-step-badge">{viewedGame.actions.length}/20</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-xs btn-ghost"
                      onClick={() => setBalanceAuditOpen((v) => !v)}
                    >
                      {t('wr.breakdownBtn')}
                    </button>
                  </div>

                  <div className="balance-row">
                    <span className="balance-pct blue">
                      {blueTeamName(series)} {Math.round(balance.blue * 100)}%
                    </span>
                    <div className="balance-track" aria-label={t('wr.label')}>
                      <div className="balance-fill blue" style={{ width: `${balance.blue * 100}%` }} />
                      <div className="balance-fill red" style={{ width: `${balance.red * 100}%` }} />
                    </div>
                    <span className="balance-pct red">
                      {Math.round(balance.red * 100)}% {redTeamName(series)}
                    </span>
                  </div>

                  {balanceAuditOpen && (
                    <div className="balance-audit">
                      <span>
                        {t('wr.champDiff')}: {(balance.champDiff * 100).toFixed(1)}pts
                      </span>
                      <span>
                        {t('wr.compAdj')}: B -{(balance.blueCompPenalty * 100).toFixed(1)} / R -
                        {(balance.redCompPenalty * 100).toFixed(1)}
                      </span>
                      <span>
                        {t('wr.sideEdge')}: {(balance.sideEdge * 100).toFixed(1)}pts
                      </span>
                    </div>
                  )}
                </section>

                <CopilotDock
                  locale={locale}
                  advice={advice}
                  teams={scouting.teams}
                  opponentId={copilotOppId}
                  ourSide={ourSide}
                  champById={champById}
                  canLock={!viewingHistory && Boolean(liveStep)}
                  llmConfigured={llmReady}
                  llmLoading={copilotLlmLoading}
                  llmMarkdown={copilotLlmMd}
                  onChangeOpponent={(id) => {
                    setCopilotOppId(id);
                    setCopilotLlmMd('');
                  }}
                  onChangeOurSide={setOurSide}
                  onLockChampion={handleLockChampion}
                  onNarrate={handleNarrateCopilot}
                />

                <ChampionPool
                  locale={locale}
                  series={series}
                  champions={champions}
                  champById={champById}
                  onSelectChampion={handleLockChampion}
                  onUndo={handleUndo}
                  onSwapSides={handleSwapSides}
                  onResetGame={handleResetGame}
                  onNextGame={handleNextGame}
                  onResetSeries={() => startFreshSeries(setupFormat, setupBlueId, setupRedId, setupPatch)}
                />
              </div>

              <TeamPanel
                side="R"
                teamName={redTeamName(series)}
                bans={breakdown.red.bans}
                resolvedPicks={redRoles}
                isWinner={viewedGame.winner === 'red'}
                isActiveTurn={Boolean(liveStep && liveStep.side === 'R')}
                nextStep={liveStep}
                lastLockedKey={lastLockedKey}
                champById={champById}
                locale={locale}
                onToggleWin={() => handleToggleWin('red')}
                onChangePickRole={(cid, r) => handleChangePickRole('R', cid, r)}
              />
            </section>

            <section className="analytics-row">
              <CompositionRadar
                locale={locale}
                blueName={blueTeamName(series)}
                redName={redTeamName(series)}
                blueComp={blueComp}
                redComp={redComp}
                champById={champById}
              />
              <DualDepletion
                locale={locale}
                depletion={depletion}
                scouting={scouting}
                champById={champById}
              />
            </section>

            <SeriesSummary
              locale={locale}
              series={series}
              champById={champById}
              onCopyText={(text) => {
                copyTextWithFallback(text).then((ok) => {
                  if (ok) showToast(t('toast.exportCopied'));
                });
              }}
            />
          </>
        )}

        {activeTab === 'scouting' && scouting && (
          <ScoutingView
            locale={locale}
            scouting={scouting}
            selectedTeamId={scoutTeamId}
            champById={champById}
            totalChampions={champions.length}
            llmConfigured={llmReady}
            llmLoading={briefLlmLoading}
            llmMarkdown={briefLlmMd}
            onSelectTeam={(id) => {
              setScoutTeamId(id);
              setBriefLlmMd('');
            }}
            onDraftVsTeam={handleDraftVsTeam}
            onCopyBrief={(text) => {
              copyTextWithFallback(text).then((ok) => {
                if (ok) showToast(t('toast.briefCopied'));
              });
            }}
            onNarrateBrief={handleNarrateBrief}
          />
        )}
      </main>

      <footer className="bcast-footer">{t('footer.built')}</footer>

      <SettingsDrawer
        open={settingsOpen}
        locale={locale}
        onClose={() => setSettingsOpen(false)}
        onConfigChanged={setLlmCfg}
        onToast={showToast}
      />

      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </>
  );
}
