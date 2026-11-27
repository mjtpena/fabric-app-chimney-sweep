import { Callout, Card, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { DRIFT_CONFIG } from '../domain/config';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader title="About Chimney Sweep" />

      <Callout tone="info">
        Chimney Sweep scores cloud and Fabric cost centres, never the people who own them. It supports FinOps triage and
        is not financial or accounting advice.
      </Callout>

      <Section title="Transparent statistical model">
        <Card>
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Rule</Th>
                  <Th>Formula / threshold</Th>
                </Tr>
              </thead>
              <tbody>
                <Tr>
                  <Td className="font-medium">Weekday baseline</Td>
                  <Td>
                    Median of same weekday over {DRIFT_CONFIG.BASELINE_WEEKS} weeks ending {DRIFT_CONFIG.GUARD_GAP_DAYS}{' '}
                    days before target (guard gap). Requires ≥ {DRIFT_CONFIG.MIN_WEEKDAY_POINTS} points. Scale ={' '}
                    {DRIFT_CONFIG.MAD_SCALE} × MAD, floored at {DRIFT_CONFIG.SCALE_FLOOR_PCT * 100}% of expected.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Robust spike (Iglewicz–Hoaglin)</Td>
                  <Td>
                    One-sided modified z: M = {DRIFT_CONFIG.MODIFIED_Z_CONST} × (x − median) / MAD. Flags overspend at M
                    ≥ {DRIFT_CONFIG.SPIKE_THRESHOLD} (tightened to M ≥ {DRIFT_CONFIG.FREEZE_SPIKE_THRESHOLD} during 24
                    Dec – 2 Jan freeze window).
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Tabular CUSUM (creep & level shift)</Td>
                  <Td>
                    S_t = max(0, S_(t−1) + z_t − {DRIFT_CONFIG.CUSUM_K}), alarm at S ≥ {DRIFT_CONFIG.CUSUM_H}. Positive
                    rising residual slope without a spike classifies as creep; otherwise level-shift.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Known-change annotations</Td>
                  <Td>
                    Days within ±{DRIFT_CONFIG.ANNOTATION_WINDOW_DAYS} day are excluded from baselines. Alerts within ±
                    {DRIFT_CONFIG.ANNOTATION_TOLERANCE_PCT} percentage points of expectedDeltaPct are created already
                    explained.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Month-end projection</Td>
                  <Td>
                    Spend to date + Σ over remaining days of (mean of last {DRIFT_CONFIG.PROJECTION_WINDOW_DAYS} days ÷
                    its weekday factors) × each remaining day&apos;s weekday factor.
                  </Td>
                </Tr>
              </tbody>
            </Table>
          </TableWrap>
        </Card>
      </Section>

      <Section title="Model limits">
        <Card>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
            <li>Cost centres with fewer than 4 same-weekday history points report insufficient history rather than guessing.</li>
            <li>Dismissing drift alerts is restricted to Owners (admin) in domain logic; all authenticated users may explain alerts.</li>
            <li>Projections assume the last 7 days&apos; weekday-adjusted run rate holds through month end.</li>
          </ul>
        </Card>
      </Section>
    </div>
  );
}
