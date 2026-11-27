import { boolean, date, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
  exclude: ['ownerSub', 'createdAt'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
export class Kitty {
  @uuid()
  id!: string;

  @text({ min: 3, max: 80 })
  kittyName!: string;

  @text({ max: 3 })
  baseCurrency!: string;

  @boolean()
  closed!: boolean;

  @text({ max: 64 })
  ownerSub!: string;

  @date()
  createdAt!: Date;
}
