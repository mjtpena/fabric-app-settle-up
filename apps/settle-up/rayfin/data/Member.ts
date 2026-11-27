import { entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
  exclude: ['kittyId', 'ownerSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
export class Member {
  @uuid()
  id!: string;

  @uuid()
  kittyId!: string;

  @text({ max: 64 })
  ownerSub!: string;

  @text({ max: 64, optional: true })
  memberSub?: string;

  @text({ min: 2, max: 80 })
  displayName!: string;
}
