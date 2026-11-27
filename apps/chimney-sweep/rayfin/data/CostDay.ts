import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class CostDay {
  @uuid() id!: string;
  @uuid() centreId!: string;
  @date() day!: Date;
  @decimal() amount!: number;
  @decimal({ optional: true }) usageUnits?: number;
  @text({ max: 100 }) createdBy!: string;
}
