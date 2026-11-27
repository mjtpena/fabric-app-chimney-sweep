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
  TextArea,
  Th,
  Tr,
} from '@x10/shared/ui';

import { parseCostCsv, toIsoDay } from '../domain/drift';
import { addCostDay, loadAll } from '../domain/store';
import type { Schema } from '../model';

const SAMPLE_CSV = `centre,day,amount
ML Notebooks,2026-11-26,652.40
Telemetry Logs,2026-11-26,645.10
Unknown Centre,2026-11-26,120.00`;

export function FluePage() {
  const { store, me } = useApp<Schema>();
  const fetcher = useCallback(() => loadAll(store), [store]);
  const state = useAsync(fetcher, [fetcher]);

  const [centreId, setCentreId] = useState('');
  const [day, setDay] = useState(() => toIsoDay(new Date()));
  const [amount, setAmount] = useState('');
  const [csvText, setCsvText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const centres = state.data?.centres ?? [];
  const selectedCentreId = centreId || centres[0]?.id || '';

  const parsedCsv = useMemo(
    () => (csvText.trim() ? parseCostCsv(csvText, centres) : null),
    [csvText, centres],
  );

  async function handleAddSingle(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      await addCostDay(store, { centreId: selectedCentreId, day, amount: Number(amount) }, me.sub);
      setAmount('');
      setNotice('Daily cost recorded.');
      state.reload();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save cost day.');
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv() {
    if (!parsedCsv || parsedCsv.rows.length === 0) return;
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      for (const row of parsedCsv.rows) {
        await addCostDay(store, { centreId: row.centreId, day: row.day, amount: row.amount }, me.sub);
      }
      setNotice(`Imported ${parsedCsv.rows.length} daily cost rows.`);
      setCsvText('');
      state.reload();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Flue" />
      <DataState state={state}>
        {() => (
          <>
        {err && <InlineError error={err} />}
        {notice && <Callout tone="ok">{notice}</Callout>}

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Log single cost day">
            <Card>
              <form onSubmit={handleAddSingle} className="space-y-4">
                <Field label="Cost centre" htmlFor="flue-centre">
                  <Select
                    id="flue-centre"
                    aria-label="Cost centre"
                    value={selectedCentreId}
                    onChange={(e) => setCentreId(e.target.value)}
                  >
                    {centres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.kind})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Day" htmlFor="flue-day">
                  <Input
                    id="flue-day"
                    aria-label="Day"
                    type="date"
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Amount ($)" htmlFor="flue-amount">
                  <Input
                    id="flue-amount"
                    aria-label="Amount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="640.00"
                    required
                  />
                </Field>
                <Button type="submit" disabled={busy}>
                  Record cost day
                </Button>
              </form>
            </Card>
          </Section>

          <Section title="CSV import (centre,day,amount)">
            <Card>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted">Paste rows with header centre,day,amount</span>
                  <Button variant="ghost" size="sm" onClick={() => setCsvText(SAMPLE_CSV)}>
                    Load sample
                  </Button>
                </div>
                <TextArea
                  aria-label="CSV input"
                  rows={6}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="centre,day,amount"
                />
                {parsedCsv && (
                  <div className="space-y-2 text-xs">
                    <div className="flex gap-2">
                      <Badge tone="ok">{parsedCsv.rows.length} valid</Badge>
                      {parsedCsv.errors.length > 0 && (
                        <Badge tone="bad">{parsedCsv.errors.length} row errors</Badge>
                      )}
                    </div>
                    {parsedCsv.errors.length > 0 && (
                      <TableWrap>
                        <Table>
                          <thead>
                            <Tr>
                              <Th numeric>Line</Th>
                              <Th>Error</Th>
                            </Tr>
                          </thead>
                          <tbody>
                            {parsedCsv.errors.map((e) => (
                              <Tr key={e.line}>
                                <Td numeric>{e.line}</Td>
                                <Td>{e.message}</Td>
                              </Tr>
                            ))}
                          </tbody>
                        </Table>
                      </TableWrap>
                    )}
                  </div>
                )}
                <Button
                  onClick={handleImportCsv}
                  disabled={busy || !parsedCsv || parsedCsv.rows.length === 0}
                >
                  Import valid rows
                </Button>
              </div>
            </Card>
          </Section>
        </div>
          </>
        )}
      </DataState>
    </div>
  );
}
