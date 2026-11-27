import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type CostKind = 'compute' | 'storage' | 'network' | 'database' | 'ai' | 'other';
export type AlertKind = 'spike' | 'level-shift' | 'creep';
export type AlertStatus = 'open' | 'explained' | 'dismissed';

export const limits = {
  centreName: { min: 3, max: 80 },
  team: { max: 100 },
  annotationLabel: { min: 3, max: 100 },
  explanation: { max: 300 },
} as const;

export interface CostCentre {
  id: string;
  name: string;
  kind: CostKind;
  team: string;
  budgetMonthly: number;
  createdBy: string;
}

export interface CostDay {
  id: string;
  centreId: string;
  day: string;
  amount: number;
  usageUnits: number | null;
  createdBy: string;
}

export interface Annotation {
  id: string;
  centreId: string;
  day: string;
  label: string;
  expectedDeltaPct: number;
  createdBy: string;
}

export interface DriftAlert {
  id: string;
  centreId: string;
  detectedOn: string;
  kind: AlertKind;
  score: number;
  expected: number;
  actual: number;
  status: AlertStatus;
  explanation: string | null;
  resolvedBy: string | null;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  CostCentre: CostCentre;
  CostDay: CostDay;
  Annotation: Annotation;
  DriftAlert: DriftAlert;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  CostCentre: {
    name: 'CostCentre',
    fields: {
      id: 'uuid',
      name: 'text',
      kind: 'set',
      team: 'text',
      budgetMonthly: 'decimal',
      createdBy: 'text',
    },
  },
  CostDay: {
    name: 'CostDay',
    fields: {
      id: 'uuid',
      centreId: 'uuid',
      day: 'date',
      amount: 'decimal',
      usageUnits: 'decimal',
      createdBy: 'text',
    },
  },
  Annotation: {
    name: 'Annotation',
    fields: {
      id: 'uuid',
      centreId: 'uuid',
      day: 'date',
      label: 'text',
      expectedDeltaPct: 'decimal',
      createdBy: 'text',
    },
  },
  DriftAlert: {
    name: 'DriftAlert',
    fields: {
      id: 'uuid',
      centreId: 'uuid',
      detectedOn: 'date',
      kind: 'set',
      score: 'decimal',
      expected: 'decimal',
      actual: 'decimal',
      status: 'set',
      explanation: 'text',
      resolvedBy: 'text',
    },
  },
};
