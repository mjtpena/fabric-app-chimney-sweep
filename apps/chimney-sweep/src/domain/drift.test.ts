import { describe, expect, it } from 'vitest';

import type { Annotation, CostCentre, CostDay } from '../model';
import { DRIFT_CONFIG } from './config';
import {
  addDaysIso,
  analyzeCentre,
  computeMonthProjection,
  isInFreezeWindow,
  parseCostCsv,
  parseIsoDay,
} from './drift';

function makeCentre(overrides: Partial<CostCentre> = {}): CostCentre {
  return {
    id: 'c-1',
    name: 'Test Centre',
    kind: 'compute',
    team: 'Platform',
    budgetMonthly: 20000,
    createdBy: 'demo-admin',
    ...overrides,
  };
}

function makeWeekdaySeries(
  centreId: string,
  endIso: string,
  totalDays: number,
  weekdayAmount: number,
  weekendRatio = 0.55,
  mutator?: (offset: number, base: number, dayIso: string) => number,
): CostDay[] {
  const out: CostDay[] = [];
  for (let offset = -(totalDays - 1); offset <= 0; offset++) {
    const dayIso = addDaysIso(endIso, offset);
    const dow = parseIsoDay(dayIso).getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    const base = weekdayAmount * (isWeekend ? weekendRatio : 1.0);
    // Tiny deterministic ripple so MAD is non-zero
    const ripple = ((Math.abs(offset * 17) % 5) - 2) * 0.008;
    const raw = base * (1 + ripple);
    const amount = mutator ? mutator(offset, raw, dayIso) : raw;
    out.push({
      id: `d-${offset}`,
      centreId,
      day: `${dayIso}T00:00:00.000Z`,
      amount: Number(amount.toFixed(2)),
      usageUnits: null,
      createdBy: 'demo-admin',
    });
  }
  return out;
}

describe('Chimney Sweep drift rules', () => {
  it('AC1: Monday 80% above Sunday is not flagged; runaway spike is flagged', () => {
    const today = '2026-11-16'; // Monday
    const centre = makeCentre({ id: 'c-spike', name: 'ML Notebooks' });
    // Weekend is 55% of weekday -> Monday is ~81.8% above Sunday
    const days = makeWeekdaySeries('c-spike', today, 90, 640, 0.55, (offset, base) =>
      offset === -4 ? base * 2.4 : base,
    );
    const result = analyzeCentre(centre, days, [], today);
    const mondayPoint = result.points.find((p) => p.day === today);
    expect(mondayPoint?.flaggedKind).toBeNull();
    expect(Math.abs(mondayPoint?.z ?? 0)).toBeLessThan(1.5);

    const spikeDay = addDaysIso(today, -4);
    const spikeAlert = result.detected.find((a) => a.detectedOn === spikeDay);
    expect(spikeAlert).toBeDefined();
    expect(spikeAlert?.kind).toBe('spike');
    expect(spikeAlert?.score).toBeGreaterThanOrEqual(DRIFT_CONFIG.SPIKE_THRESHOLD);
  });

  it('AC2: creeping centre raises a creep alert via CUSUM on a day where no single-day M exceeds 3.5', () => {
    const today = '2026-11-16';
    const centre = makeCentre({ id: 'c-creep', name: 'Telemetry Logs', kind: 'storage' });
    const days = makeWeekdaySeries('c-creep', today, 90, 410, 0.55, (offset, base) => {
      if (offset >= -39) {
        const creepDay = offset + 40;
        return base * Math.pow(1.012, creepDay);
      }
      return base;
    });
    const result = analyzeCentre(centre, days, [], today);
    const creepAlert = result.detected.find((a) => a.kind === 'creep');
    expect(creepAlert).toBeDefined();
    const creepPoint = result.points.find((p) => p.day === creepAlert?.detectedOn);
    expect(creepPoint?.z).toBeLessThan(DRIFT_CONFIG.SPIKE_THRESHOLD);
    expect(creepPoint?.cusum).toBeGreaterThanOrEqual(DRIFT_CONFIG.CUSUM_H);
  });

  it('AC3: annotated migration produces an explained alert, not an open one', () => {
    const today = '2026-11-16';
    const migDay = addDaysIso(today, -10);
    const centre = makeCentre({ id: 'c-mig', name: 'Warehouse Prod', kind: 'database' });
    const days = makeWeekdaySeries('c-mig', today, 90, 890, 0.55, (offset, base) =>
      offset === -10 ? base * 1.35 : base,
    );
    const ann: Annotation = {
      id: 'a-1',
      centreId: 'c-mig',
      day: `${migDay}T00:00:00.000Z`,
      label: 'Planned Warehouse V2 migration',
      expectedDeltaPct: 35,
      createdBy: 'demo-user',
    };
    const result = analyzeCentre(centre, days, [ann], today);
    const alert = result.detected.find((a) => a.detectedOn === migDay);
    expect(alert).toBeDefined();
    expect(alert?.status).toBe('explained');
    expect(alert?.explanation).toContain('Planned Warehouse V2 migration');
  });

  it('AC4: month-end projection names the exact budget crossing date', () => {
    const today = '2026-11-16';
    const centre = makeCentre({ id: 'c-proj', budgetMonthly: 10000 });
    // Flat 500/day -> 16 days = 8000 spent; crosses 10000 on day 21 (2026-11-21)
    const days = makeWeekdaySeries('c-proj', today, 40, 500, 1.0, (_o, _b) => 500);
    const proj = computeMonthProjection(centre, days, today);
    expect(proj.spendToDate).toBe(8000);
    expect(proj.projectedMonthEnd).toBe(15000);
    expect(proj.budgetCrossDate).toBe('2026-11-21');
    expect(proj.daysUntilCross).toBe(5);
  });

  it('AC5: freeze window tightens spike threshold to M >= 3.0', () => {
    expect(isInFreezeWindow('2026-12-26')).toBe(true);
    expect(isInFreezeWindow('2027-01-02')).toBe(true);
    expect(isInFreezeWindow('2026-11-16')).toBe(false);

    // Value with z around 3.2: passes outside freeze (3.5), flagged inside freeze (3.0)
    const outsideToday = '2026-11-16';
    const freezeToday = '2026-12-26';
    const centre = makeCentre({ id: 'c-freeze' });
    // Floor scale is 2% of 1000 = 20. z = 3.2 -> +64 => 1064
    const makeFlat = (endIso: string) =>
      makeWeekdaySeries('c-freeze', endIso, 70, 1000, 1.0, (offset) => (offset === 0 ? 1064 : 1000));

    const outRes = analyzeCentre(centre, makeFlat(outsideToday), [], outsideToday);
    const inRes = analyzeCentre(centre, makeFlat(freezeToday), [], freezeToday);

    expect(outRes.detected.some((d) => d.detectedOn === outsideToday)).toBe(false);
    expect(inRes.detected.some((d) => d.detectedOn === freezeToday && d.kind === 'spike')).toBe(true);
  });

  it('parses CSV and reports row-level validation errors', () => {
    const centres = [makeCentre({ id: 'c-1', name: 'ML Notebooks' })];
    const csv = [
      'centre,day,amount',
      'ML Notebooks,2026-11-16,712.50',
      'Unknown Centre,2026-11-16,100',
      'ML Notebooks,bad-date,100',
      'ML Notebooks,2026-11-15,-5',
    ].join('\n');
    const parsed = parseCostCsv(csv, centres);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].amount).toBe(712.5);
    expect(parsed.errors).toHaveLength(3);
  });
});
