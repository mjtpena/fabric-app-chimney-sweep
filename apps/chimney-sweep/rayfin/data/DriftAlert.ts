import { date, decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type AlertKind = 'spike' | 'level-shift' | 'creep';
export type AlertStatus = 'open' | 'explained' | 'dismissed';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update', { include: ['status', 'explanation', 'resolvedBy'] })
export class DriftAlert {
  @uuid() id!: string;
  @uuid() centreId!: string;
  @date() detectedOn!: Date;
  @set('spike', 'level-shift', 'creep') kind!: AlertKind;
  @decimal() score!: number;
  @decimal() expected!: number;
  @decimal() actual!: number;
  @set('open', 'explained', 'dismissed') status!: AlertStatus;
  @text({ max: 300, optional: true }) explanation?: string;
  @text({ max: 100, optional: true }) resolvedBy?: string;
}
