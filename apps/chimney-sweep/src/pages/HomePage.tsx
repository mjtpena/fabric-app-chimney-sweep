import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAsync, usePolling } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  DataState,
  FloatingPanel,
  Legend,
  LensBar,
  StagePage,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  useHotkeys,
} from '@x10/shared/ui';

import { DRIFT_CONFIG } from '../domain/config';
import { analyzeCentre, daysToFreezeEnd, isInFreezeWindow, toIsoDay, type CentreAnalysis } from '../domain/drift';
import { loadAll } from '../domain/store';
import type { Schema } from '../model';
import { ChimneySkyline, type SkylineLens } from '../stage/ChimneySkyline';

const LENSES: Array<{ value: SkylineLens; label: string; key?: string }> = [
  { value: 'z', label: "Today's z", key: '1' },
  { value: 'projection', label: 'Projection', key: '2' },
  { value: 'alert', label: 'Alert kind', key: '3' },
  { value: 'kind', label: 'Cost kind', key: '4' },
  { value: 'cusum', label: 'CUSUM', key: '5' },
];

const VIEW_ROLES = [
  { value: 'engineer', label: 'Engineer' },
  { value: 'owner', label: 'Owner' },
] as const;

type SortKey = 'name' | 'budget' | 'z' | 'cusum' | 'projected';

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 72;
      const y = 20 - ((v - min) / span) * 16;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width="76" height="24" viewBox="0 0 76 24" aria-hidden="true" className="inline-block align-middle">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.6" points={pts} className="text-accent-11" />
    </svg>
  );
}

export function HomePage() {
  const { store, me } = useApp<Schema>();
  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<SkylineLens>('z');
  const [roleView, setRoleView] = useState<string>(me.isAdmin ? 'owner' : 'engineer');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('projected');

  const fetcher = useCallback(() => loadAll(store), [store]);
  const state = useAsync(fetcher, [fetcher]);
  usePolling(state.reload, 5000);

  const todayIso = useMemo(() => {
    const days = state.data?.days ?? [];
    if (days.length > 0) return days[days.length - 1].day.slice(0, 10);
    return toIsoDay(new Date());
  }, [state.data]);

  const analyses = useMemo<CentreAnalysis[]>(() => {
    if (!state.data) return [];
    const { centres, days, annotations } = state.data;
    return centres.map((centre) => {
      const cDays = days.filter((d) => d.centreId === centre.id);
      const cAnns = annotations.filter((a) => a.centreId === centre.id);
      return analyzeCentre(centre, cDays, cAnns, todayIso);
    });
  }, [state.data, todayIso]);

  const alerts = state.data?.alerts ?? [];
  const openAlerts = useMemo(() => alerts.filter((a) => a.status === 'open'), [alerts]);
  const freezeActive = isInFreezeWindow(todayIso);
  const freezeDaysLeft = daysToFreezeEnd(todayIso);

  const todayItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      tone: 'bad' | 'warn' | 'info' | 'ok';
      centreId?: string;
    }> = [];

    for (const a of openAlerts.slice(0, 2)) {
      const c = analyses.find((x) => x.centre.id === a.centreId);
      if (!c) continue;
      items.push({
        id: c.centre.id,
        title: `${c.centre.name} · ${a.kind}`,
        detail: `Score ${a.score.toFixed(1)} ($${a.actual.toFixed(0)} vs $${a.expected.toFixed(0)} expected)`,
        tone: a.kind === 'spike' ? 'bad' : 'warn',
        centreId: c.centre.id,
      });
    }

    const overBudget = analyses
      .filter((a) => a.projection.budgetCrossDate !== null)
      .sort((a, b) => (a.projection.daysUntilCross ?? 99) - (b.projection.daysUntilCross ?? 99));
    if (overBudget[0]) {
      const top = overBudget[0];
      items.push({
        id: `proj-${top.centre.id}`,
        title: `${top.centre.name} crosses budget`,
        detail: `Projected ${top.projection.budgetCrossDate} ($${top.projection.projectedMonthEnd.toLocaleString()} / $${top.centre.budgetMonthly.toLocaleString()})`,
        tone: 'bad',
        centreId: top.centre.id,
      });
    }

    const cusumOnly = analyses.find(
      (a) => a.cusumAlarmActive && !openAlerts.some((al) => al.centreId === a.centre.id),
    );
    if (cusumOnly) {
      items.push({
        id: `cusum-${cusumOnly.centre.id}`,
        title: `${cusumOnly.centre.name} CUSUM alarm`,
        detail: `S = ${cusumOnly.latest?.cusum.toFixed(1)} (threshold ${DRIFT_CONFIG.CUSUM_H})`,
        tone: 'warn',
        centreId: cusumOnly.centre.id,
      });
    }

    items.push({
      id: 'freeze-status',
      title: freezeActive ? `Freeze window active (${freezeDaysLeft}d left)` : 'Standard threshold active',
      detail: freezeActive
        ? `Spike threshold tightened to M ≥ ${DRIFT_CONFIG.FREEZE_SPIKE_THRESHOLD}`
        : `M ≥ ${DRIFT_CONFIG.SPIKE_THRESHOLD} (tightens to ${DRIFT_CONFIG.FREEZE_SPIKE_THRESHOLD} on 24 Dec – 2 Jan)`,
      tone: freezeActive ? 'warn' : 'info',
    });

    return items.slice(0, 5);
  }, [analyses, openAlerts, freezeActive, freezeDaysLeft]);

  useHotkeys({
    '1': () => setLens('z'),
    '2': () => setLens('projection'),
    '3': () => setLens('alert'),
    '4': () => setLens('kind'),
    '5': () => setLens('cusum'),
    v: () => setRoleView((r) => (r === 'owner' ? 'engineer' : 'owner')),
    Escape: () => setFocusedId(null),
  });

  const focusedAnalysis = useMemo(
    () => analyses.find((a) => a.centre.id === focusedId) ?? null,
    [analyses, focusedId],
  );

  const sortedAnalyses = useMemo(() => {
    const copy = [...analyses];
    copy.sort((a, b) => {
      if (sortKey === 'name') return a.centre.name.localeCompare(b.centre.name);
      if (sortKey === 'budget') return b.centre.budgetMonthly - a.centre.budgetMonthly;
      if (sortKey === 'z') return (b.latest?.z ?? -99) - (a.latest?.z ?? -99);
      if (sortKey === 'cusum') return (b.latest?.cusum ?? 0) - (a.latest?.cusum ?? 0);
      return b.projection.overBudgetPct - a.projection.overBudgetPct;
    });
    return copy;
  }, [analyses, sortKey]);

  const legendItems = [
    { label: 'Pale plume: within expected band', color: '#94a3b8' },
    { label: 'Soot puff: outside band (z ≥ 2.2 or CUSUM ≥ 5)', color: '#1e293b' },
    { label: 'Dotted rim: expected weekday band', color: '#f97316' },
    { label: 'Gold dot: annotated known change', color: '#f59e0b' },
  ];

  return (
    <DataState state={state}>
      {() => (
      <StagePage
        label="Chimney smoke skyline"
        view={view}
        title="Chimney Sweep"
        meta={`${analyses.length} centres · ${openAlerts.length} open alerts · ${roleView === 'owner' ? 'Owner view' : 'Engineer view'}`}
        breadcrumb={
          focusedAnalysis
            ? [
                { label: 'Skyline', onClick: () => setFocusedId(null) },
                { label: focusedAnalysis.centre.name },
              ]
            : [{ label: 'Skyline' }]
        }
        topRight={<ViewToggle value={view} onChange={setView} stageLabel="Skyline" glass={view === 'stage'} />}
        lenses={<LensBar lenses={LENSES} value={lens} onChange={(v) => setLens(v as SkylineLens)} />}
        legend={<Legend title="Plume key" items={legendItems} collapsible />}
        bottomRight={
          <ViewAsSwitch
            options={[...VIEW_ROLES]}
            value={roleView}
            onChange={setRoleView}
          />
        }
        side={
          <TodayPanel
            bare
            items={todayItems.map((it) => ({
              id: it.id,
              title: it.title,
              detail: it.detail,
              severity: it.tone,
            }))}
            activeId={focusedId ?? undefined}
            onSelect={(item) => {
              const found = todayItems.find((t) => t.id === item.id);
              if (found?.centreId) setFocusedId(found.centreId);
            }}
          />
        }
        sideCount={todayItems.length}
        stage={
          <div className="relative h-full w-[calc(100%-var(--side-w,0px))]">
            <ChimneySkyline
              analyses={analyses}
              alerts={alerts}
              lens={lens}
              focusedId={focusedId}
              onFocus={setFocusedId}
            />
            {focusedAnalysis && (
              <div className="pointer-events-auto absolute bottom-20 left-4 z-20 max-w-sm">
                <FloatingPanel>
                  <div className="space-y-2 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-fg">{focusedAnalysis.centre.name}</span>
                      <Badge tone="neutral">{focusedAnalysis.centre.kind}</Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                      <div>
                        <div className="text-muted">Today z</div>
                        <div className="font-semibold">{focusedAnalysis.latest?.z?.toFixed(2) ?? '—'}</div>
                      </div>
                      <div>
                        <div className="text-muted">CUSUM S</div>
                        <div className="font-semibold">{focusedAnalysis.latest?.cusum.toFixed(2) ?? '0.00'}</div>
                      </div>
                      <div>
                        <div className="text-muted">Projected</div>
                        <div className="font-semibold">
                          ${Math.round(focusedAnalysis.projection.projectedMonthEnd).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    {focusedAnalysis.projection.budgetCrossDate && (
                      <div className="text-xs text-muted">
                        Crosses ${focusedAnalysis.centre.budgetMonthly.toLocaleString()} budget on{' '}
                        <span className="font-mono font-semibold text-fg">
                          {focusedAnalysis.projection.budgetCrossDate}
                        </span>
                      </div>
                    )}
                    <div className="flex gap-3 pt-1 text-xs">
                      <Link to="/soot-book" className="text-accent-11 underline">
                        Open Soot book
                      </Link>
                      <Link to="/sweep" className="text-accent-11 underline">
                        Annotate change
                      </Link>
                    </div>
                  </div>
                </FloatingPanel>
              </div>
            )}
          </div>
        }
        list={
          <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted">Sort by:</span>
              {(['projected', 'z', 'cusum', 'budget', 'name'] as SortKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortKey(k)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    sortKey === k ? 'bg-accent-3 text-accent-11' : 'bg-surface text-muted hover:text-fg'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Cost centre</Th>
                    <Th>Kind</Th>
                    <Th>28d trend</Th>
                    <Th numeric>Today z</Th>
                    <Th numeric>CUSUM S</Th>
                    <Th numeric>Projected</Th>
                    <Th numeric>Budget</Th>
                    <Th>Crosses budget</Th>
                  </Tr>
                </thead>
                <tbody>
                  {sortedAnalyses.map((a) => {
                    const last28 = a.points.slice(-28).map((p) => p.amount);
                    return (
                      <Tr key={a.centre.id}>
                        <Td className="font-medium text-fg">{a.centre.name}</Td>
                        <Td>
                          <Badge tone="neutral">{a.centre.kind}</Badge>
                        </Td>
                        <Td>
                          <Sparkline values={last28} />
                        </Td>
                        <Td numeric>{a.latest?.z !== null && a.latest?.z !== undefined ? a.latest.z.toFixed(2) : '—'}</Td>
                        <Td numeric>{a.latest?.cusum.toFixed(2) ?? '0.00'}</Td>
                        <Td numeric>${Math.round(a.projection.projectedMonthEnd).toLocaleString()}</Td>
                        <Td numeric>${a.centre.budgetMonthly.toLocaleString()}</Td>
                        <Td>
                          {a.projection.budgetCrossDate ? (
                            <Badge tone="bad">{a.projection.budgetCrossDate}</Badge>
                          ) : (
                            <Badge tone="ok">Under budget</Badge>
                          )}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        }
      />
      )}
    </DataState>
  );
}
