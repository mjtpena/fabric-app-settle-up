import { decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.createdBySub).or(claims.sub.eq(item.ownerSub)),
})
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBySub).or(claims.sub.eq(item.ownerSub)),
  exclude: ['expenseId', 'kittyId', 'ownerSub', 'createdBySub'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.createdBySub).or(claims.sub.eq(item.ownerSub)),
})
export class Share {
  @uuid()
  id!: string;

  @uuid()
  expenseId!: string;

  @uuid()
  kittyId!: string;

  @text({ max: 64 })
  ownerSub!: string;

  @uuid()
  memberId!: string;

  @decimal()
  weight!: number;

  @decimal()
  owed!: number;

  @text({ max: 64 })
  createdBySub!: string;
}
