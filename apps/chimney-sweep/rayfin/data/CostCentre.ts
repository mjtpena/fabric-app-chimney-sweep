import { decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type CostKind = 'compute' | 'storage' | 'network' | 'database' | 'ai' | 'other';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class CostCentre {
  @uuid() id!: string;
  @text({ min: 3, max: 80 }) name!: string;
  @set('compute', 'storage', 'network', 'database', 'ai', 'other') kind!: CostKind;
  @text({ max: 100 }) team!: string;
  @decimal() budgetMonthly!: number;
  @text({ max: 100 }) createdBy!: string;
}
