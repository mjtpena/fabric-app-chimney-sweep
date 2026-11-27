import type { AlertKind, AlertStatus, Annotation, CostCentre, CostDay, DriftAlert } from '../model';
import { DRIFT_CONFIG } from './config';

export interface DayPoint {
  day: string;
  amount: number;
  expected: number | null;
  scale: number | null;
  z: number | null;
  cusum: number;
  sufficient: boolean;
  flaggedKind: AlertKind | null;
  annotation: Annotation | null;
  inFreeze: boolean;
}

export interface DetectedDrift {
  centreId: string;
  detectedOn: string;
  kind: AlertKind;
  score: number;
  expected: number;
  actual: number;
  status: AlertStatus;
  explanation: string | null;
  startDay: string | null;
}

export interface MonthProjection {
  month: string;
  spendToDate: number;
  projectedMonthEnd: number;
  budgetMonthly: number;
  overBudgetPct: number;
  budgetCrossDate: string | null;
  daysUntilCross: number | null;
}

export interface CentreAnalysis {
  centre: CostCentre;
  points: DayPoint[];
  latest: DayPoint | null;
  detected: DetectedDrift[];
  projection: MonthProjection;
  cusumAlarmActive: boolean;
  cusumStartDay: string | null;
  weekdayFactors: number[];
}

export interface ReplaySummary {
  windowDays: number;
  spikeThreshold: number;
  cusumH: number;
  spikeCount: number;
  levelShiftCount: number;
  creepCount: number;
  explainedCount: number;
  events: DetectedDrift[];
}

export function toIsoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseIsoDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const dt = parseIsoDay(iso);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return toIsoDay(dt);
}

export function diffDaysIso(a: string, b: string): number {
  return Math.round((parseIsoDay(a).getTime() - parseIsoDay(b).getTime()) / 86_400_000);
}

export function isInFreezeWindow(dayIso: string): boolean {
  const dt = parseIsoDay(dayIso);
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const { startMonth, startDay, endMonth, endDay } = DRIFT_CONFIG.FREEZE_WINDOW;
  if (m === startMonth && d >= startDay) return true;
  if (m === endMonth && d <= endDay) return true;
  return false;
}

export function daysToFreezeEnd(todayIso: string): number | null {
  if (!isInFreezeWindow(todayIso)) return null;
  const dt = parseIsoDay(todayIso);
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const endYear = m === 12 ? y + 1 : y;
  const endIso = `${endYear}-01-0${DRIFT_CONFIG.FREEZE_WINDOW.endDay}`;
  return Math.max(0, diffDaysIso(endIso, todayIso));
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function mad(values: number[], med?: number): number {
  if (values.length === 0) return 0;
  const m = med ?? median(values);
  const absDevs = values.map((v) => Math.abs(v - m));
  return median(absDevs);
}

export function computeBaseline(
  dayMap: Map<string, number>,
  targetDay: string,
  excludedDays: Set<string>,
): { expected: number; madVal: number; scale: number; count: number; sufficient: boolean } {
  const samples: number[] = [];
  for (let w = 0; w < DRIFT_CONFIG.BASELINE_WEEKS; w++) {
    const offset = -(DRIFT_CONFIG.GUARD_GAP_DAYS + w * 7);
    const candidateDay = addDaysIso(targetDay, offset);
    if (excludedDays.has(candidateDay)) continue;
    const val = dayMap.get(candidateDay);
    if (val !== undefined && Number.isFinite(val)) {
      samples.push(val);
    }
  }
  if (samples.length < DRIFT_CONFIG.MIN_WEEKDAY_POINTS) {
    return { expected: 0, madVal: 0, scale: 0, count: samples.length, sufficient: false };
  }
  const expected = median(samples);
  const madVal = mad(samples, expected);
  const rawScale = DRIFT_CONFIG.MAD_SCALE * madVal;
  const floorScale = Math.abs(expected) * DRIFT_CONFIG.SCALE_FLOOR_PCT;
  const scale = Math.max(rawScale, floorScale, 0.01);
  return { expected, madVal, scale, count: samples.length, sufficient: true };
}

export function computeModifiedZ(actual: number, expected: number, madVal: number): number {
  const effectiveMad = Math.max(madVal, (Math.abs(expected) * DRIFT_CONFIG.SCALE_FLOOR_PCT) / DRIFT_CONFIG.MAD_SCALE, 0.01);
  return (DRIFT_CONFIG.MODIFIED_Z_CONST * (actual - expected)) / effectiveMad;
}

function linearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function findMatchingAnnotation(
  annotations: Annotation[],
  dayIso: string,
): Annotation | null {
  for (const ann of annotations) {
    const annDay = ann.day.slice(0, 10);
    if (Math.abs(diffDaysIso(dayIso, annDay)) <= DRIFT_CONFIG.ANNOTATION_WINDOW_DAYS) {
      return ann;
    }
  }
  return null;
}

export function annotationExplains(
  annotation: Annotation,
  expected: number,
  actual: number,
): boolean {
  if (expected <= 0) return false;
  const actualDeltaPct = ((actual - expected) / expected) * 100;
  return Math.abs(actualDeltaPct - annotation.expectedDeltaPct) <= DRIFT_CONFIG.ANNOTATION_TOLERANCE_PCT;
}

export function computeWeekdayFactors(days: CostDay[]): number[] {
  const sums = [0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const d of days) {
    const dow = parseIsoDay(d.day).getUTCDay();
    sums[dow] += d.amount;
    counts[dow] += 1;
  }
  const means = sums.map((s, i) => (counts[i] > 0 ? s / counts[i] : 0));
  const nonZero = means.filter((m) => m > 0);
  const overall = nonZero.length > 0 ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 1;
  if (overall <= 0) return [1, 1, 1, 1, 1, 1, 1];
  return means.map((m) => (m > 0 ? m / overall : 1));
}

export function computeMonthProjection(
  centre: CostCentre,
  sortedDays: CostDay[],
  todayIso: string,
): MonthProjection {
  const todayDt = parseIsoDay(todayIso);
  const year = todayDt.getUTCFullYear();
  const monthIdx = todayDt.getUTCMonth();
  const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const todayDom = todayDt.getUTCDate();

  const factors = computeWeekdayFactors(sortedDays);
  const monthDays = sortedDays.filter((d) => d.day.slice(0, 7) === monthPrefix && d.day.slice(0, 10) <= todayIso);
  const spendToDate = monthDays.reduce((acc, d) => acc + d.amount, 0);

  const recent = sortedDays.filter((d) => d.day.slice(0, 10) <= todayIso).slice(-DRIFT_CONFIG.PROJECTION_WINDOW_DAYS);
  let normalizedDaily = 0;
  if (recent.length > 0) {
    const meanRecent = recent.reduce((acc, d) => acc + d.amount, 0) / recent.length;
    const meanFactor =
      recent.reduce((acc, d) => acc + factors[parseIsoDay(d.day).getUTCDay()], 0) / recent.length;
    normalizedDaily = meanFactor > 0 ? meanRecent / meanFactor : meanRecent;
  }

  let running = 0;
  let budgetCrossDate: string | null = null;
  for (const d of monthDays) {
    running += d.amount;
    if (budgetCrossDate === null && running > centre.budgetMonthly) {
      budgetCrossDate = d.day.slice(0, 10);
    }
  }

  let projected = spendToDate;
  for (let dom = todayDom + 1; dom <= daysInMonth; dom++) {
    const iso = `${monthPrefix}-${String(dom).padStart(2, '0')}`;
    const dow = parseIsoDay(iso).getUTCDay();
    const expectedDay = normalizedDaily * factors[dow];
    projected += expectedDay;
    if (budgetCrossDate === null && projected > centre.budgetMonthly) {
      budgetCrossDate = iso;
    }
  }

  const overBudgetPct =
    centre.budgetMonthly > 0 ? ((projected - centre.budgetMonthly) / centre.budgetMonthly) * 100 : 0;
  const daysUntilCross = budgetCrossDate ? diffDaysIso(budgetCrossDate, todayIso) : null;

  return {
    month: monthPrefix,
    spendToDate: Number(spendToDate.toFixed(2)),
    projectedMonthEnd: Number(projected.toFixed(2)),
    budgetMonthly: centre.budgetMonthly,
    overBudgetPct: Number(overBudgetPct.toFixed(1)),
    budgetCrossDate,
    daysUntilCross,
  };
}

export function analyzeCentre(
  centre: CostCentre,
  centreDays: CostDay[],
  centreAnnotations: Annotation[],
  todayIso: string,
  options?: {
    spikeThreshold?: number;
    freezeSpikeThreshold?: number;
    cusumH?: number;
    forceFreeze?: boolean;
  },
): CentreAnalysis {
  const spikeThreshold = options?.spikeThreshold ?? DRIFT_CONFIG.SPIKE_THRESHOLD;
  const freezeSpikeThreshold = options?.freezeSpikeThreshold ?? DRIFT_CONFIG.FREEZE_SPIKE_THRESHOLD;
  const cusumH = options?.cusumH ?? DRIFT_CONFIG.CUSUM_H;

  const sorted = [...centreDays].sort((a, b) => a.day.localeCompare(b.day));
  const dayMap = new Map<string, number>();
  for (const d of sorted) {
    dayMap.set(d.day.slice(0, 10), d.amount);
  }

  const excludedDays = new Set<string>();
  for (const ann of centreAnnotations) {
    const base = ann.day.slice(0, 10);
    for (let delta = -DRIFT_CONFIG.ANNOTATION_WINDOW_DAYS; delta <= DRIFT_CONFIG.ANNOTATION_WINDOW_DAYS; delta++) {
      excludedDays.add(addDaysIso(base, delta));
    }
  }

  const points: DayPoint[] = [];
  const detected: DetectedDrift[] = [];
  let cusum = 0;
  let lastZeroDay: string | null = null;
  let cusumAlarmedForRun = false;
  const zHistorySinceZero: number[] = [];

  for (const d of sorted) {
    const dayIso = d.day.slice(0, 10);
    const ann = findMatchingAnnotation(centreAnnotations, dayIso);
    const inFreeze = options?.forceFreeze ?? isInFreezeWindow(dayIso);
    const activeThreshold = inFreeze ? freezeSpikeThreshold : spikeThreshold;
    const base = computeBaseline(dayMap, dayIso, excludedDays);

    if (!base.sufficient) {
      points.push({
        day: dayIso,
        amount: d.amount,
        expected: null,
        scale: null,
        z: null,
        cusum: 0,
        sufficient: false,
        flaggedKind: null,
        annotation: ann,
        inFreeze,
      });
      continue;
    }

    const z = computeModifiedZ(d.amount, base.expected, base.madVal);
    const isSpike = z >= activeThreshold;

    const prevCusum = cusum;
    cusum = Math.max(0, prevCusum + z - DRIFT_CONFIG.CUSUM_K);
    if (prevCusum === 0 && cusum > 0) {
      lastZeroDay = dayIso;
      zHistorySinceZero.length = 0;
      cusumAlarmedForRun = false;
    }
    if (cusum > 0) {
      zHistorySinceZero.push(z);
    } else {
      lastZeroDay = null;
      zHistorySinceZero.length = 0;
      cusumAlarmedForRun = false;
    }

    let flaggedKind: AlertKind | null = null;

    if (isSpike) {
      flaggedKind = 'spike';
      excludedDays.add(dayIso);
      const explained = ann !== null && annotationExplains(ann, base.expected, d.amount);
      detected.push({
        centreId: centre.id,
        detectedOn: dayIso,
        kind: 'spike',
        score: Number(z.toFixed(2)),
        expected: Number(base.expected.toFixed(2)),
        actual: Number(d.amount.toFixed(2)),
        status: explained ? 'explained' : 'open',
        explanation: explained ? `Matched annotation: ${ann.label} (${ann.expectedDeltaPct >= 0 ? '+' : ''}${ann.expectedDeltaPct}%)` : null,
        startDay: dayIso,
      });
    } else if (cusum >= cusumH && !cusumAlarmedForRun) {
      const slope = linearSlope(zHistorySinceZero);
      const firstHalf = zHistorySinceZero.slice(0, Math.max(1, Math.floor(zHistorySinceZero.length / 2)));
      const secondHalf = zHistorySinceZero.slice(Math.max(1, Math.floor(zHistorySinceZero.length / 2)));
      const meanFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const meanSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      const isCreep = slope > 0.04 && meanSecond > meanFirst + 0.15;
      flaggedKind = isCreep ? 'creep' : 'level-shift';
      cusumAlarmedForRun = true;
      excludedDays.add(dayIso);

      const explained = ann !== null && annotationExplains(ann, base.expected, d.amount);
      detected.push({
        centreId: centre.id,
        detectedOn: dayIso,
        kind: flaggedKind,
        score: Number(cusum.toFixed(2)),
        expected: Number(base.expected.toFixed(2)),
        actual: Number(d.amount.toFixed(2)),
        status: explained ? 'explained' : 'open',
        explanation: explained ? `Matched annotation: ${ann.label} (${ann.expectedDeltaPct >= 0 ? '+' : ''}${ann.expectedDeltaPct}%)` : null,
        startDay: lastZeroDay,
      });
    }

    points.push({
      day: dayIso,
      amount: d.amount,
      expected: Number(base.expected.toFixed(2)),
      scale: Number(base.scale.toFixed(2)),
      z: Number(z.toFixed(2)),
      cusum: Number(cusum.toFixed(2)),
      sufficient: true,
      flaggedKind,
      annotation: ann,
      inFreeze,
    });
  }

  const projection = computeMonthProjection(centre, sorted, todayIso);
  const latest = points.length > 0 ? points[points.length - 1] : null;
  const weekdayFactors = computeWeekdayFactors(sorted);

  return {
    centre,
    points,
    latest,
    detected,
    projection,
    cusumAlarmActive: (latest?.cusum ?? 0) >= cusumH,
    cusumStartDay: lastZeroDay,
    weekdayFactors,
  };
}

export function replayThreshold(
  centre: CostCentre,
  centreDays: CostDay[],
  centreAnnotations: Annotation[],
  todayIso: string,
  windowDays: number,
  spikeThreshold: number,
  cusumH: number,
  forceFreeze = false,
): ReplaySummary {
  const analysis = analyzeCentre(centre, centreDays, centreAnnotations, todayIso, {
    spikeThreshold,
    freezeSpikeThreshold: spikeThreshold,
    cusumH,
    forceFreeze,
  });
  const cutoff = addDaysIso(todayIso, -windowDays);
  const events = analysis.detected.filter((e) => e.detectedOn >= cutoff && e.detectedOn <= todayIso);
  return {
    windowDays,
    spikeThreshold,
    cusumH,
    spikeCount: events.filter((e) => e.kind === 'spike').length,
    levelShiftCount: events.filter((e) => e.kind === 'level-shift').length,
    creepCount: events.filter((e) => e.kind === 'creep').length,
    explainedCount: events.filter((e) => e.status === 'explained').length,
    events,
  };
}

export interface ParsedCostRow {
  centreId: string;
  centreName: string;
  day: string;
  amount: number;
}

export interface CsvRowError {
  line: number;
  raw: string;
  message: string;
}

export function parseCostCsv(
  csvText: string,
  centres: CostCentre[],
): { rows: ParsedCostRow[]; errors: CsvRowError[] } {
  const byName = new Map(centres.map((c) => [c.name.trim().toLowerCase(), c]));
  const lines = csvText.split(/\r?\n/);
  const rows: ParsedCostRow[] = [];
  const errors: CsvRowError[] = [];

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    if (lineNum === 1 && trimmed.toLowerCase().startsWith('centre,')) return;

    const parts = trimmed.split(',').map((p) => p.trim());
    if (parts.length < 3) {
      errors.push({ line: lineNum, raw: trimmed, message: 'Expected 3 columns: centre,day,amount' });
      return;
    }
    const [centreRaw, dayRaw, amountRaw] = parts;
    const centre = byName.get(centreRaw.toLowerCase());
    if (!centre) {
      errors.push({ line: lineNum, raw: trimmed, message: `Unknown cost centre "${centreRaw}"` });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayRaw)) {
      errors.push({ line: lineNum, raw: trimmed, message: `Invalid date "${dayRaw}" (use YYYY-MM-DD)` });
      return;
    }
    const amount = Number(amountRaw);
    if (!Number.isFinite(amount) || amount < 0) {
      errors.push({ line: lineNum, raw: trimmed, message: `Invalid amount "${amountRaw}"` });
      return;
    }
    rows.push({ centreId: centre.id, centreName: centre.name, day: dayRaw, amount });
  });

  return { rows, errors };
}

export function findAlertsExplainedByAnnotation(
  alerts: DriftAlert[],
  annotation: Pick<Annotation, 'centreId' | 'day' | 'expectedDeltaPct'>,
): DriftAlert[] {
  return alerts.filter((a) => {
    if (a.centreId !== annotation.centreId) return false;
    if (a.status !== 'open') return false;
    if (Math.abs(diffDaysIso(a.detectedOn.slice(0, 10), annotation.day.slice(0, 10))) > DRIFT_CONFIG.ANNOTATION_WINDOW_DAYS) {
      return false;
    }
    return annotationExplains(
      { id: '', label: '', createdBy: '', ...annotation },
      a.expected,
      a.actual,
    );
  });
}
