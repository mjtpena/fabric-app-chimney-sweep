import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import { addDaysIso, analyzeCentre, parseIsoDay, toIsoDay } from './domain/drift';
import type { Annotation, CostCentre, CostDay, CostKind, Schema } from './model';

function mulberry32(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CentreSpec {
  name: string;
  kind: CostKind;
  team: string;
  baseWeekday: number;
  budgetMonthly: number;
  scenario?: 'spike' | 'level-shift' | 'creep' | 'migration' | 'over-budget';
}

const CENTRE_SPECS: CentreSpec[] = [
  { name: 'Fabric F64 Core', kind: 'compute', team: 'Platform', baseWeekday: 1180, budgetMonthly: 39000, scenario: 'level-shift' },
  { name: 'ML Notebooks', kind: 'ai', team: 'Data Science', baseWeekday: 640, budgetMonthly: 18500, scenario: 'spike' },
  { name: 'Telemetry Logs', kind: 'storage', team: 'Observability', baseWeekday: 410, budgetMonthly: 13500, scenario: 'creep' },
  { name: 'Warehouse Prod', kind: 'database', team: 'Analytics', baseWeekday: 890, budgetMonthly: 29000, scenario: 'migration' },
  { name: 'Eventhouse Stream', kind: 'compute', team: 'Real-Time Ops', baseWeekday: 760, budgetMonthly: 16200, scenario: 'over-budget' },
  { name: 'Lakehouse Bronze', kind: 'storage', team: 'Data Eng', baseWeekday: 340, budgetMonthly: 10500 },
  { name: 'Copilot Gateway', kind: 'ai', team: 'AI Platform', baseWeekday: 520, budgetMonthly: 16000 },
  { name: 'SQL Analytics Pool', kind: 'database', team: 'Finance BI', baseWeekday: 470, budgetMonthly: 14500 },
  { name: 'VNet Egress Hub', kind: 'network', team: 'Cloud Net', baseWeekday: 260, budgetMonthly: 8200 },
  { name: 'Spark ETL Fleet', kind: 'compute', team: 'Data Eng', baseWeekday: 580, budgetMonthly: 17800 },
  { name: 'Backup Vault Cold', kind: 'storage', team: 'Platform', baseWeekday: 190, budgetMonthly: 6000 },
  { name: 'API Edge Proxy', kind: 'network', team: 'Core Infra', baseWeekday: 230, budgetMonthly: 7400 },
  { name: 'Semantic Model Cache', kind: 'database', team: 'Analytics', baseWeekday: 310, budgetMonthly: 9800 },
  { name: 'Shared Dev Sandbox', kind: 'other', team: 'Engineering', baseWeekday: 165, budgetMonthly: 5500 },
];

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const adminSub = 'demo-admin';
  const engSub = 'demo-user';
  const todayIso = toIsoDay(ctx.now);
  const totalDays = 90;

  const centreRepo = store.repo('CostCentre');
  const dayRepo = store.repo('CostDay');
  const annRepo = store.repo('Annotation');
  const alertRepo = store.repo('DriftAlert');

  const centres: CostCentre[] = [];
  for (let i = 0; i < CENTRE_SPECS.length; i++) {
    const spec = CENTRE_SPECS[i];
    const c = await centreRepo.create({
      name: spec.name,
      kind: spec.kind,
      team: spec.team,
      budgetMonthly: spec.budgetMonthly,
      createdBy: i % 2 === 0 ? adminSub : engSub,
    });
    centres.push(c);
  }

  const allDaysByCentre = new Map<string, CostDay[]>();
  const allAnnsByCentre = new Map<string, Annotation[]>();

  for (let i = 0; i < CENTRE_SPECS.length; i++) {
    const spec = CENTRE_SPECS[i];
    const centre = centres[i];
    const rng = mulberry32(9101 + i * 7919);
    const days: CostDay[] = [];
    const anns: Annotation[] = [];

    if (spec.scenario === 'migration') {
      const migDay = addDaysIso(todayIso, -10);
      const ann = await annRepo.create({
        centreId: centre.id,
        day: `${migDay}T00:00:00.000Z`,
        label: 'Planned Warehouse V2 migration',
        expectedDeltaPct: 35,
        createdBy: engSub,
      });
      anns.push(ann);
    }

    for (let offset = -(totalDays - 1); offset <= 0; offset++) {
      const dayIso = addDaysIso(todayIso, offset);
      const dow = parseIsoDay(dayIso).getUTCDay();
      const isWeekend = dow === 0 || dow === 6;
      const weekdayMult = isWeekend ? 0.55 : 1.0;
      const noise = 1 + (rng() - 0.5) * 0.06;
      let amount = spec.baseWeekday * weekdayMult * noise;

      if (spec.scenario === 'spike' && offset === -4) {
        amount *= 2.45;
      } else if (spec.scenario === 'level-shift' && offset >= -35) {
        amount *= 1.32;
      } else if (spec.scenario === 'creep' && offset >= -39) {
        const creepDay = offset + 40; // 1..40
        amount *= Math.pow(1.012, creepDay);
      } else if (spec.scenario === 'migration' && offset === -10) {
        amount *= 1.35;
      } else if (spec.scenario === 'over-budget') {
        // Ensure steady pace that crosses budget ~6 days after today
        const todayDt = parseIsoDay(todayIso);
        const dom = todayDt.getUTCDate();
        const targetDaily = spec.budgetMonthly / Math.max(1, dom + 6);
        const factor = isWeekend ? 0.55 : 1.0;
        const avgFactor = (5 * 1.0 + 2 * 0.55) / 7;
        amount = (targetDaily / avgFactor) * factor * (1 + (rng() - 0.5) * 0.04);
      }

      const row = await dayRepo.create({
        centreId: centre.id,
        day: `${dayIso}T00:00:00.000Z`,
        amount: Number(amount.toFixed(2)),
        usageUnits: Number((amount * 1.8).toFixed(1)),
        createdBy: i % 2 === 0 ? adminSub : engSub,
      });
      days.push(row);
    }

    allDaysByCentre.set(centre.id, days);
    allAnnsByCentre.set(centre.id, anns);
  }

  for (const centre of centres) {
    const days = allDaysByCentre.get(centre.id) ?? [];
    const anns = allAnnsByCentre.get(centre.id) ?? [];
    const analysis = analyzeCentre(centre, days, anns, todayIso);
    for (const d of analysis.detected) {
      await alertRepo.create({
        centreId: d.centreId,
        detectedOn: `${d.detectedOn}T00:00:00.000Z`,
        kind: d.kind,
        score: d.score,
        expected: d.expected,
        actual: d.actual,
        status: d.status,
        explanation: d.explanation,
        resolvedBy: d.status === 'explained' ? engSub : null,
      });
    }
  }
}
