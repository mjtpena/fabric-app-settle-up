import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type SplitMode = 'equal' | 'shares' | 'percent' | 'exact';

export const limits = {
  kittyName: { min: 3, max: 80 },
  baseCurrency: { max: 3 },
  displayName: { min: 2, max: 80 },
  expenseTitle: { min: 3, max: 80 },
  currency: { max: 3 },
  reference: { max: 80 },
} as const;

export interface Kitty {
  id: string;
  kittyName: string;
  baseCurrency: string;
  closed: boolean;
  ownerSub: string;
  createdAt: string;
}

export interface Member {
  id: string;
  kittyId: string;
  ownerSub: string;
  memberSub: string | null;
  displayName: string;
}

export interface Expense {
  id: string;
  kittyId: string;
  ownerSub: string;
  title: string;
  paidById: string;
  amount: number;
  currency: string;
  fxRate: number;
  tipPct: number;
  splitMode: SplitMode;
  occurredAt: string;
  createdBySub: string;
}

export interface Share {
  id: string;
  expenseId: string;
  kittyId: string;
  ownerSub: string;
  memberId: string;
  weight: number;
  owed: number;
  createdBySub: string;
}

export interface Payment {
  id: string;
  kittyId: string;
  ownerSub: string;
  fromId: string;
  toId: string;
  amount: number;
  reference: string | null;
  paidAt: string;
  createdBySub: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  Kitty: Kitty;
  Member: Member;
  Expense: Expense;
  Share: Share;
  Payment: Payment;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  Kitty: {
    name: 'Kitty',
    fields: {
      id: 'uuid',
      kittyName: 'text',
      baseCurrency: 'text',
      closed: 'bool',
      ownerSub: 'text',
      createdAt: 'date',
    },
  },
  Member: {
    name: 'Member',
    fields: {
      id: 'uuid',
      kittyId: 'uuid',
      ownerSub: 'text',
      memberSub: 'text',
      displayName: 'text',
    },
  },
  Expense: {
    name: 'Expense',
    fields: {
      id: 'uuid',
      kittyId: 'uuid',
      ownerSub: 'text',
      title: 'text',
      paidById: 'uuid',
      amount: 'decimal',
      currency: 'text',
      fxRate: 'decimal',
      tipPct: 'decimal',
      splitMode: 'set',
      occurredAt: 'date',
      createdBySub: 'text',
    },
  },
  Share: {
    name: 'Share',
    fields: {
      id: 'uuid',
      expenseId: 'uuid',
      kittyId: 'uuid',
      ownerSub: 'text',
      memberId: 'uuid',
      weight: 'decimal',
      owed: 'decimal',
      createdBySub: 'text',
    },
  },
  Payment: {
    name: 'Payment',
    fields: {
      id: 'uuid',
      kittyId: 'uuid',
      ownerSub: 'text',
      fromId: 'uuid',
      toId: 'uuid',
      amount: 'decimal',
      reference: 'text',
      paidAt: 'date',
      createdBySub: 'text',
    },
  },
};
