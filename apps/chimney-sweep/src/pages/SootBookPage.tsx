import { useCallback, useMemo, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  DataState,
  EmptyState,
  FilterSelect,
  InlineError,
  Input,
  PageHeader,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Toolbar,
  Tr,
} from '@x10/shared/ui';

import { dismissAlert, explainAlert, loadAll } from '../domain/store';
import type { AlertStatus, Schema } from '../model';

export function SootBookPage() {
  const { store, me } = useApp<Schema>();
  const fetcher = useCallback(() => loadAll(store), [store]);
  const state = useAsync(fetcher, [fetcher]);

  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const centresById = useMemo(
    () => new Map((state.data?.centres ?? []).map((c) => [c.id, c])),
    [state.data],
  );

  const alerts = state.data?.alerts ?? [];
  const filtered = useMemo(
    () => (statusFilter === 'all' ? alerts : alerts.filter((a) => a.status === statusFilter)),
    [alerts, statusFilter],
  );

  const openCount = alerts.filter((a) => a.status === 'open').length;
  const explainedCount = alerts.filter((a) => a.status === 'explained').length;
  const dismissedCount = alerts.filter((a) => a.status === 'dismissed').length;

  async function onExplain(alertId: string) {
    setErr(null);
    setBusyId(alertId);
    try {
      await explainAlert(store, alertId, notes[alertId] || 'Reviewed by engineering', me.sub);
      state.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not explain alert.');
    } finally {
      setBusyId(null);
    }
  }

  async function onDismiss(alertId: string) {
    setErr(null);
    setBusyId(alertId);
    try {
      await dismissAlert(store, alertId, notes[alertId] || 'Dismissed by owner', me.sub, Boolean(me.isAdmin));
      state.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not dismiss alert.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Soot book" />
      <DataState state={state}>
        {() => (
          <>
        <StatStrip>
          <Stat label="Open alerts" value={String(openCount)} />
          <Stat label="Explained" value={String(explainedCount)} />
          <Stat label="Dismissed" value={String(dismissedCount)} />
        </StatStrip>

        {err && <InlineError error={err} />}
        {!me.isAdmin && (
          <Callout tone="info">
            Signed in as Engineer. You can explain alerts; only an Owner (admin) can dismiss alerts.
          </Callout>
        )}

        <Toolbar>
          <FilterSelect
            label="Status"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as 'all' | AlertStatus)}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'open', label: 'Open' },
              { value: 'explained', label: 'Explained' },
              { value: 'dismissed', label: 'Dismissed' },
            ]}
          />
        </Toolbar>

        {filtered.length === 0 ? (
          <EmptyState title="No alerts match this filter" />
        ) : (
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Date</Th>
                  <Th>Cost centre</Th>
                  <Th>Kind</Th>
                  <Th numeric>Score</Th>
                  <Th numeric>Expected</Th>
                  <Th numeric>Actual</Th>
                  <Th>Status</Th>
                  <Th>Action</Th>
                </Tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const centre = centresById.get(a.centreId);
                  return (
                    <Tr key={a.id}>
                      <Td className="font-mono text-xs">{a.detectedOn.slice(0, 10)}</Td>
                      <Td className="font-medium text-fg">{centre?.name ?? a.centreId}</Td>
                      <Td>
                        <Badge tone={a.kind === 'spike' ? 'bad' : 'warn'}>{a.kind}</Badge>
                      </Td>
                      <Td numeric>{a.score.toFixed(2)}</Td>
                      <Td numeric>${a.expected.toFixed(0)}</Td>
                      <Td numeric>${a.actual.toFixed(0)}</Td>
                      <Td>
                        <Badge tone={a.status === 'open' ? 'bad' : a.status === 'explained' ? 'ok' : 'neutral'}>
                          {a.status}
                        </Badge>
                      </Td>
                      <Td>
                        {a.status === 'open' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              aria-label={`Explanation for ${centre?.name ?? a.id}`}
                              placeholder="Root cause…"
                              value={notes[a.id] ?? ''}
                              onChange={(e) => setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                              className="w-40"
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyId === a.id}
                              onClick={() => onExplain(a.id)}
                            >
                              Explain
                            </Button>
                            {me.isAdmin && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyId === a.id}
                                onClick={() => onDismiss(a.id)}
                              >
                                Dismiss
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted">{a.explanation ?? '—'}</span>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
          </>
        )}
      </DataState>
    </div>
  );
}
