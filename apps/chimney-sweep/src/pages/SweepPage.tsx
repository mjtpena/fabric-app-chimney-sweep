import { useCallback, useMemo, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  Card,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { findAlertsExplainedByAnnotation, toIsoDay } from '../domain/drift';
import { createAnnotation, loadAll } from '../domain/store';
import type { Schema } from '../model';

export function SweepPage() {
  const { store, me } = useApp<Schema>();
  const fetcher = useCallback(() => loadAll(store), [store]);
  const state = useAsync(fetcher, [fetcher]);

  const [centreId, setCentreId] = useState('');
  const [day, setDay] = useState(() => toIsoDay(new Date()));
  const [label, setLabel] = useState('');
  const [expectedDeltaPct, setExpectedDeltaPct] = useState('35');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const centres = state.data?.centres ?? [];
  const alerts = state.data?.alerts ?? [];
  const annotations = state.data?.annotations ?? [];
  const selectedCentreId = centreId || centres[0]?.id || '';

  const previewMatches = useMemo(() => {
    const pct = Number(expectedDeltaPct);
    if (!selectedCentreId || !Number.isFinite(pct)) return [];
    return findAlertsExplainedByAnnotation(alerts, {
      centreId: selectedCentreId,
      day,
      expectedDeltaPct: pct,
    });
  }, [alerts, selectedCentreId, day, expectedDeltaPct]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await createAnnotation(
        store,
        {
          centreId: selectedCentreId,
          day,
          label,
          expectedDeltaPct: Number(expectedDeltaPct),
        },
        me.sub,
      );
      setLabel('');
      setNotice(
        res.explainedCount > 0
          ? `Annotation saved and ${res.explainedCount} matching open alert(s) marked explained.`
          : 'Annotation saved. Days within ±1 day are excluded from future baselines.',
      );
      state.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create annotation.');
    } finally {
      setBusy(false);
    }
  }

  const centresById = useMemo(() => new Map(centres.map((c) => [c.id, c])), [centres]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Sweep" />
      <DataState state={state}>
        {() => (
          <>
        {err && <InlineError error={err} />}
        {notice && <Callout tone="ok">{notice}</Callout>}

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Annotate a known change">
            <Card>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Field label="Cost centre" htmlFor="sweep-centre">
                  <Select
                    id="sweep-centre"
                    aria-label="Cost centre"
                    value={selectedCentreId}
                    onChange={(e) => setCentreId(e.target.value)}
                  >
                    {centres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Change day" htmlFor="sweep-day">
                  <Input
                    id="sweep-day"
                    aria-label="Change day"
                    type="date"
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Change label" htmlFor="sweep-label">
                  <Input
                    id="sweep-label"
                    aria-label="Change label"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Planned capacity cutover"
                    required
                  />
                </Field>
                <Field label="Expected delta (%)" htmlFor="sweep-delta">
                  <Input
                    id="sweep-delta"
                    aria-label="Expected delta percent"
                    type="number"
                    step="1"
                    value={expectedDeltaPct}
                    onChange={(e) => setExpectedDeltaPct(e.target.value)}
                    required
                  />
                </Field>
                {previewMatches.length > 0 && (
                  <Callout tone="info">
                    This annotation matches {previewMatches.length} open alert(s) within ±1 day and ±10 percentage points.
                  </Callout>
                )}
                <Button type="submit" disabled={busy}>
                  Save annotation
                </Button>
              </form>
            </Card>
          </Section>

          <Section title="Recorded annotations">
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Day</Th>
                    <Th>Cost centre</Th>
                    <Th>Label</Th>
                    <Th numeric>Expected Δ</Th>
                  </Tr>
                </thead>
                <tbody>
                  {annotations.map((a) => (
                    <Tr key={a.id}>
                      <Td className="font-mono text-xs">{a.day.slice(0, 10)}</Td>
                      <Td className="font-medium text-fg">{centresById.get(a.centreId)?.name ?? a.centreId}</Td>
                      <Td>{a.label}</Td>
                      <Td numeric>
                        <Badge tone="neutral">
                          {a.expectedDeltaPct >= 0 ? '+' : ''}
                          {a.expectedDeltaPct}%
                        </Badge>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Section>
        </div>
          </>
        )}
      </DataState>
    </div>
  );
}
