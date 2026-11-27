import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class Annotation {
  @uuid() id!: string;
  @uuid() centreId!: string;
  @date() day!: Date;
  @text({ min: 3, max: 100 }) label!: string;
  @decimal() expectedDeltaPct!: number;
  @text({ max: 100 }) createdBy!: string;
}
