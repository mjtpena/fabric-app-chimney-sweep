import { PermissionError, RuleError, type DataStore } from '@x10/shared/data';

import {
  limits,
  type Annotation,
  type CostCentre,
  type CostDay,
  type CostKind,
  type DriftAlert,
  type Schema,
} from '../model';
import { findAlertsExplainedByAnnotation } from './drift';

export interface WorkspaceData {
  centres: CostCentre[];
  days: CostDay[];
  annotations: Annotation[];
  alerts: DriftAlert[];
}

export async function loadAll(store: DataStore<Schema>): Promise<WorkspaceData> {
  const [centres, days, annotations, alerts] = await Promise.all([
    store.repo('CostCentre').list(),
    store.repo('CostDay').list({ limit: 2000 }),
    store.repo('Annotation').list(),
    store.repo('DriftAlert').list(),
  ]);
  return {
    centres: [...centres].sort((a, b) => b.budgetMonthly - a.budgetMonthly),
    days: [...days].sort((a, b) => a.day.localeCompare(b.day)),
    annotations: [...annotations].sort((a, b) => b.day.localeCompare(a.day)),
    alerts: [...alerts].sort((a, b) => b.detectedOn.localeCompare(a.detectedOn)),
  };
}

export async function createCostCentre(
  store: DataStore<Schema>,
  input: { name: string; kind: CostKind; team: string; budgetMonthly: number },
  actorSub: string,
): Promise<CostCentre> {
  const name = input.name.trim();
  if (name.length < limits.centreName.min || name.length > limits.centreName.max) {
    throw new RuleError(`Name must be ${limits.centreName.min}–${limits.centreName.max} characters.`);
  }
  if (!Number.isFinite(input.budgetMonthly) || input.budgetMonthly <= 0) {
    throw new RuleError('Monthly budget must be positive.');
  }
  return store.repo('CostCentre').create({
    name,
    kind: input.kind,
    team: input.team.trim().slice(0, limits.team.max),
    budgetMonthly: input.budgetMonthly,
    createdBy: actorSub,
  });
}

export async function addCostDay(
  store: DataStore<Schema>,
  input: { centreId: string; day: string; amount: number; usageUnits?: number | null },
  actorSub: string,
): Promise<CostDay> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day)) {
    throw new RuleError('Day must be YYYY-MM-DD.');
  }
  if (!Number.isFinite(input.amount) || input.amount < 0) {
    throw new RuleError('Amount must be zero or positive.');
  }
  const repo = store.repo('CostDay');
  const existing = await repo.list({ limit: 2000 });
  const dup = existing.find((d) => d.centreId === input.centreId && d.day.slice(0, 10) === input.day);
  if (dup) {
    return repo.update(dup.id, {
      amount: input.amount,
      usageUnits: input.usageUnits ?? null,
    });
  }
  return repo.create({
    centreId: input.centreId,
    day: `${input.day}T00:00:00.000Z`,
    amount: input.amount,
    usageUnits: input.usageUnits ?? null,
    createdBy: actorSub,
  });
}

export async function explainAlert(
  store: DataStore<Schema>,
  alertId: string,
  explanation: string,
  actorSub: string,
): Promise<DriftAlert> {
  const clean = explanation.trim();
  if (clean.length < 3) {
    throw new RuleError('Provide a brief explanation (at least 3 characters).');
  }
  return store.repo('DriftAlert').update(alertId, {
    status: 'explained',
    explanation: clean.slice(0, limits.explanation.max),
    resolvedBy: actorSub,
  });
}

export async function dismissAlert(
  store: DataStore<Schema>,
  alertId: string,
  reason: string,
  actorSub: string,
  isAdmin: boolean,
): Promise<DriftAlert> {
  if (!isAdmin) {
    throw new PermissionError('Only an Owner (admin) can dismiss drift alerts.');
  }
  const clean = reason.trim() || 'Dismissed by owner';
  return store.repo('DriftAlert').update(alertId, {
    status: 'dismissed',
    explanation: clean.slice(0, limits.explanation.max),
    resolvedBy: actorSub,
  });
}

export async function createAnnotation(
  store: DataStore<Schema>,
  input: { centreId: string; day: string; label: string; expectedDeltaPct: number },
  actorSub: string,
): Promise<{ annotation: Annotation; explainedCount: number }> {
  const label = input.label.trim();
  if (label.length < limits.annotationLabel.min || label.length > limits.annotationLabel.max) {
    throw new RuleError(`Label must be ${limits.annotationLabel.min}–${limits.annotationLabel.max} characters.`);
  }
  const annotation = await store.repo('Annotation').create({
    centreId: input.centreId,
    day: `${input.day.slice(0, 10)}T00:00:00.000Z`,
    label,
    expectedDeltaPct: input.expectedDeltaPct,
    createdBy: actorSub,
  });

  const alertRepo = store.repo('DriftAlert');
  const alerts = await alertRepo.list();
  const matches = findAlertsExplainedByAnnotation(alerts, {
    centreId: input.centreId,
    day: input.day.slice(0, 10),
    expectedDeltaPct: input.expectedDeltaPct,
  });
  for (const m of matches) {
    await alertRepo.update(m.id, {
      status: 'explained',
      explanation: `Matched annotation: ${label} (${input.expectedDeltaPct >= 0 ? '+' : ''}${input.expectedDeltaPct}%)`,
      resolvedBy: actorSub,
    });
  }
  return { annotation, explainedCount: matches.length };
}
