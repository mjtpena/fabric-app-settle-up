import { date, decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBySub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBySub).or(claims.sub.eq(item.ownerSub)),
  exclude: ['kittyId', 'ownerSub', 'createdBySub'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.createdBySub).or(claims.sub.eq(item.ownerSub)),
})
export class Expense {
  @uuid()
  id!: string;

  @uuid()
  kittyId!: string;

  @text({ max: 64 })
  ownerSub!: string;

  @text({ min: 3, max: 80 })
  title!: string;

  @uuid()
  paidById!: string;

  @decimal()
  amount!: number;

  @text({ max: 3 })
  currency!: string;

  @decimal()
  fxRate!: number;

  @decimal()
  tipPct!: number;

  @set('equal', 'shares', 'percent', 'exact')
  splitMode!: 'equal' | 'shares' | 'percent' | 'exact';

  @date()
  occurredAt!: Date;

  @text({ max: 64 })
  createdBySub!: string;
}
