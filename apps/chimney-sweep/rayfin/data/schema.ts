import { Annotation } from './Annotation.js';
import { AppMarker } from './AppMarker.js';
import { CostCentre } from './CostCentre.js';
import { CostDay } from './CostDay.js';
import { DriftAlert } from './DriftAlert.js';
import { Person } from './Person.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  CostCentre: CostCentre;
  CostDay: CostDay;
  Annotation: Annotation;
  DriftAlert: DriftAlert;
};

export const schema = [Person, AppMarker, CostCentre, CostDay, Annotation, DriftAlert];
