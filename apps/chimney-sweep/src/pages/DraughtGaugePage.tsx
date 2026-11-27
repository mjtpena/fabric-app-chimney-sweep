import { useCallback, useMemo, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Card,
  DataState,
  Field,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  Switch,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { DRIFT_CONFIG } from '../domain/config';
import { analyzeCentre, replayThreshold, toIsoDay } from '../domain/drift';
import { loadAll } from '../domain/store';
import type { Schema } from '../model';

function ReplayChart({ data }: { data: Array<{ day: string; actual: number; expected: number }> }) {
  if (data.length < 2) return null;
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.actual, d.expected])) * 1.08;
  const w = 720;
  const h = 200;
  const pad = 28;
  const toX = (i: number) => pad + (i / (data.length - 1)) * (w - pad * 2);
  const toY = (v: number) => h - pad - (v / maxVal) * (h - pad * 2);

  const actualPts = data.map((d, i) => `${toX(i).toFixed(1)},${toY(d.actual).toFixed(1)}`).join(' ');
  const expectedPts = data.map((d, i) => `${toX(i).toFixed(1)},${toY(d.expected).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-52 w-full" role="img" aria-label="60-day actual vs expected spend chart">
      <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="currentColor" strokeOpacity={0.2} />
      <polyline fill="none" stroke="#94a3b8" strokeWidth={1.6} strokeDasharray="4 4" points={expectedPts} />
      <polyline fill="none" stroke="currentColor" strokeWidth={2.2} points={actualPts} className="text-accent-11" />
      <text x={pad} y={h - 6} fontSize={10} fill="currentColor" opacity={0.6}>
        {data[0].day}
      </text>
      <text x={w - pad} y={h - 6} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.6}>
        {data[data.length - 1].day}
      </text>
    </svg>
  );
}

export function DraughtGaugePage() {
  const { store } = useApp<Schema>();
  const fetcher = useCallback(() => loadAll(store), [store]);
  const state = useAsync(fetcher, [fetcher]);

  const [centreId, setCentreId] = useState('');
  const [spikeThreshold, setSpikeThreshold] = useState<number>(DRIFT_CONFIG.SPIKE_THRESHOLD);
  const [cusumH, setCusumH] = useState<number>(DRIFT_CONFIG.CUSUM_H);
  const [simulateFreeze, setSimulateFreeze] = useState(false);

  const centres = state.data?.centres ?? [];
  const selectedCentre = centres.find((c) => c.id === centreId) ?? centres[0] ?? null;

  const todayIso = useMemo(() => {
    const days = state.data?.days ?? [];
    return days.length > 0 ? days[days.length - 1].day.slice(0, 10) : toIsoDay(new Date());
  }, [state.data]);

  const effectiveSpike = simulateFreeze ? DRIFT_CONFIG.FREEZE_SPIKE_THRESHOLD : spikeThreshold;

  const replay = useMemo(() => {
    if (!selectedCentre || !state.data) return null;
    const cDays = state.data.days.filter((d) => d.centreId === selectedCentre.id);
    const cAnns = state.data.annotations.filter((a) => a.centreId === selectedCentre.id);
    const summary = replayThreshold(selectedCentre, cDays, cAnns, todayIso, 60, effectiveSpike, cusumH, simulateFreeze);
    const analysis = analyzeCentre(selectedCentre, cDays, cAnns, todayIso, {
      spikeThreshold: effectiveSpike,
      freezeSpikeThreshold: effectiveSpike,
      cusumH,
      forceFreeze: simulateFreeze,
    });
    return { summary, analysis };
  }, [selectedCentre, state.data, todayIso, effectiveSpike, cusumH, simulateFreeze]);

  const chartData = useMemo(() => {
    if (!replay) return [];
    return replay.analysis.points.slice(-60).map((p) => ({
      day: p.day.slice(5),
      actual: p.amount,
      expected: p.expected ?? p.amount,
    }));
  }, [replay]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Draught gauge" />
      <DataState state={state}>
        {() => (
          <>
            <Card>
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label="Cost centre" htmlFor="gauge-centre">
                  <Select
                    id="gauge-centre"
                    aria-label="Replay cost centre"
                    value={selectedCentre?.id ?? ''}
                    onChange={(e) => setCentreId(e.target.value)}
                  >
                    {centres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={`Spike threshold M (${effectiveSpike.toFixed(1)})`} htmlFor="gauge-spike">
                  <input
                    id="gauge-spike"
                    aria-label="Spike threshold"
                    type="range"
                    min={2.0}
                    max={5.0}
                    step={0.1}
                    disabled={simulateFreeze}
                    value={effectiveSpike}
                    onChange={(e) => setSpikeThreshold(Number(e.target.value))}
                    className="w-full"
                  />
                </Field>
                <Field label={`CUSUM alarm h (${cusumH.toFixed(1)})`} htmlFor="gauge-cusum">
                  <input
                    id="gauge-cusum"
                    aria-label="CUSUM alarm"
                    type="range"
                    min={2.5}
                    max={8.0}
                    step={0.5}
                    value={cusumH}
                    onChange={(e) => setCusumH(Number(e.target.value))}
                    className="w-full"
                  />
                </Field>
                <Field label="Holiday freeze (M ≥ 3.0)" htmlFor="gauge-freeze">
                  <div className="pt-1">
                    <Switch checked={simulateFreeze} onChange={setSimulateFreeze} label="Simulate freeze window" />
                  </div>
                </Field>
              </div>
            </Card>

            {replay && (
              <>
                <StatStrip>
                  <Stat label="Spikes (60d)" value={String(replay.summary.spikeCount)} />
                  <Stat label="Level shifts" value={String(replay.summary.levelShiftCount)} />
                  <Stat label="Creep alarms" value={String(replay.summary.creepCount)} />
                  <Stat label="Auto-explained" value={String(replay.summary.explainedCount)} />
                </StatStrip>

                <Section title="60-day actual vs weekday baseline">
                  <Card>
                    <ReplayChart data={chartData} />
                  </Card>
                </Section>

                <Section title="Events caught in replay">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Date</Th>
                          <Th>Kind</Th>
                          <Th numeric>Score</Th>
                          <Th numeric>Expected</Th>
                          <Th numeric>Actual</Th>
                          <Th>Status</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {replay.summary.events.map((ev, i) => (
                          <Tr key={`${ev.detectedOn}-${i}`}>
                            <Td className="font-mono text-xs">{ev.detectedOn}</Td>
                            <Td>
                              <Badge tone={ev.kind === 'spike' ? 'bad' : 'warn'}>{ev.kind}</Badge>
                            </Td>
                            <Td numeric>{ev.score.toFixed(2)}</Td>
                            <Td numeric>${ev.expected.toFixed(0)}</Td>
                            <Td numeric>${ev.actual.toFixed(0)}</Td>
                            <Td>
                              <Badge tone={ev.status === 'explained' ? 'ok' : 'bad'}>{ev.status}</Badge>
                            </Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Section>
              </>
            )}
          </>
        )}
      </DataState>
    </div>
  );
}
