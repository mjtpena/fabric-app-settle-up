import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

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
export class Payment {
  @uuid()
  id!: string;

  @uuid()
  kittyId!: string;

  @text({ max: 64 })
  ownerSub!: string;

  @uuid()
  fromId!: string;

  @uuid()
  toId!: string;

  @decimal()
  amount!: number;

  @text({ max: 80, optional: true })
  reference?: string;

  @date()
  paidAt!: Date;

  @text({ max: 64 })
  createdBySub!: string;
}
