import { createMemoryStore } from '@x10/shared/data';
import { describe, expect, it } from 'vitest';

import { defs, type Expense, type Member, type Payment, type Schema, type Share } from '../model';
import { seed } from '../seed';
import { RuleError } from './errors';
import {
  computeBalances,
  computeBaseAmount,
  computePairwiseDebts,
  computeSplit,
  findSplitMismatches,
  isKittySettled,
  simplifyDebts,
} from './rules';

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Settle Up domain rules', () => {
  it('AC1: Σ owed = base for random inputs including awkward cents (property test)', () => {
    const rng = mulberry32(20261206);
    const awkwardTotals = [0.01, 0.02, 0.05, 1.0, 10.0, 33.33, 99.99, 100.0, 123.45, 999.97];

    for (const total of awkwardTotals) {
      for (const n of [1, 2, 3, 5, 7, 11]) {
        const inputs = Array.from({ length: n }, (_, i) => ({ memberId: `m${i}`, weight: 1 }));
        const split = computeSplit(total, 'equal', inputs);
        const sumCents = split.reduce((acc, s) => acc + Math.round(s.owed * 100), 0);
        expect(sumCents).toBe(Math.round(total * 100));
      }
    }

    // 100 random weighted splits
    for (let trial = 0; trial < 100; trial++) {
      const n = 2 + Math.floor(rng() * 8);
      const base = Math.round((1 + rng() * 5000) * 100) / 100;
      const inputs = Array.from({ length: n }, (_, i) => ({
        memberId: `m${i}`,
        weight: 1 + Math.floor(rng() * 10),
      }));
      const split = computeSplit(base, 'shares', inputs);
      const sumCents = split.reduce((acc, s) => acc + Math.round(s.owed * 100), 0);
      expect(sumCents).toBe(Math.round(base * 100));
    }
  });

  it('AC1: balances sum to zero across arbitrary expenses and payments', () => {
    const rng = mulberry32(42);
    const members: Member[] = Array.from({ length: 7 }, (_, i) => ({
      id: `m${i}`,
      kittyId: 'k1',
      ownerSub: 'u0',
      memberSub: null,
      displayName: `Member ${i}`,
    }));

    const expenses: Expense[] = [];
    const shares: Share[] = [];
    const payments: Payment[] = [];

    for (let eIdx = 0; eIdx < 25; eIdx++) {
      const paidById = members[Math.floor(rng() * members.length)].id;
      const amount = Math.round((5 + rng() * 250) * 100) / 100;
      const fxRate = eIdx % 4 === 0 ? 1.66 : 1;
      const tipPct = eIdx % 5 === 0 ? 0.1 : 0;
      const base = computeBaseAmount(amount, tipPct, fxRate);
      const exp: Expense = {
        id: `e${eIdx}`,
        kittyId: 'k1',
        ownerSub: 'u0',
        title: `Expense ${eIdx}`,
        paidById,
        amount,
        currency: fxRate === 1 ? 'AUD' : 'EUR',
        fxRate,
        tipPct,
        splitMode: 'equal',
        occurredAt: '2026-12-01',
        createdBySub: 'u0',
      };
      expenses.push(exp);
      const sp = computeSplit(
        base,
        'equal',
        members.map((m) => ({ memberId: m.id, weight: 1 })),
      );
      for (const s of sp) {
        shares.push({
          id: `s-${eIdx}-${s.memberId}`,
          expenseId: exp.id,
          kittyId: 'k1',
          ownerSub: 'u0',
          memberId: s.memberId,
          weight: s.weight,
          owed: s.owed,
          createdBySub: 'u0',
        });
      }
    }

    for (let pIdx = 0; pIdx < 6; pIdx++) {
      payments.push({
        id: `p${pIdx}`,
        kittyId: 'k1',
        ownerSub: 'u0',
        fromId: members[pIdx % 7].id,
        toId: members[(pIdx + 2) % 7].id,
        amount: Math.round((10 + rng() * 50) * 100) / 100,
        reference: null,
        paidAt: '2026-12-02',
        createdBySub: 'u0',
      });
    }

    const balances = computeBalances(members, expenses, shares, payments);
    const totalCents = balances.reduce((acc, b) => acc + Math.round(b.balance * 100), 0);
    expect(totalCents).toBe(0);
  });

  it('AC2: simplification yields at most n - 1 transfers and every member ends at zero (property test)', () => {
    const rng = mulberry32(999);
    for (let trial = 0; trial < 50; trial++) {
      const n = 2 + Math.floor(rng() * 9);
      const members: Member[] = Array.from({ length: n }, (_, i) => ({
        id: `m${i}`,
        kittyId: 'k1',
        ownerSub: 'u0',
        memberSub: null,
        displayName: `Member ${i}`,
      }));

      // Generate zero-sum integer cent balances
      const cents = Array.from({ length: n - 1 }, () => Math.floor((rng() - 0.5) * 40000));
      const last = -cents.reduce((a, b) => a + b, 0);
      cents.push(last);

      const balances = members.map((m, i) => ({
        memberId: m.id,
        displayName: m.displayName,
        paid: 0,
        owed: 0,
        paymentsOut: 0,
        paymentsIn: 0,
        balance: cents[i] / 100,
      }));

      const transfers = simplifyDebts(members, balances);
      expect(transfers.length).toBeLessThanOrEqual(n - 1);

      // Applying transfers brings every member to 0
      const after = new Map<string, number>();
      balances.forEach((b) => after.set(b.memberId, Math.round(b.balance * 100)));
      for (const t of transfers) {
        const tc = Math.round(t.amount * 100);
        after.set(t.fromId, (after.get(t.fromId) ?? 0) + tc);
        after.set(t.toId, (after.get(t.toId) ?? 0) - tc);
      }
      for (const v of after.values()) {
        expect(v).toBe(0);
      }
    }
  });

  it('rejects invalid percent and exact splits', () => {
    expect(() =>
      computeSplit(100, 'percent', [
        { memberId: 'a', weight: 60 },
        { memberId: 'b', weight: 30 },
      ]),
    ).toThrow(RuleError);

    expect(() =>
      computeSplit(100, 'exact', [
        { memberId: 'a', weight: 60 },
        { memberId: 'b', weight: 39 },
      ]),
    ).toThrow(RuleError);
  });

  it('seed produces 7 members, 18 expenses, 4 payments, 11 pairwise debts simplifying to 5 transfers', async () => {
    const store = createMemoryStore<Schema>(defs);
    await seed(store, {
      now: new Date('2026-12-15T10:00:00Z'),
      personas: [],
      people: [
        {
          id: 'p0',
          sub: 'demo-owner',
          displayName: 'Clara Vance',
          email: 'clara@example.com',
          isAdmin: true,
          createdAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 'p1',
          sub: 'demo-dev',
          displayName: 'Dev Patel',
          email: 'dev@example.com',
          isAdmin: false,
          createdAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 'p2',
          sub: 'demo-hannah',
          displayName: 'Hannah Cho',
          email: 'hannah@example.com',
          isAdmin: false,
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
    });

    const members = await store.repo('Member').list();
    const expenses = await store.repo('Expense').list();
    const shares = await store.repo('Share').list();
    const payments = await store.repo('Payment').list();

    expect(members).toHaveLength(7);
    expect(expenses).toHaveLength(18);
    expect(expenses.filter((e) => e.currency === 'EUR')).toHaveLength(3);
    expect(expenses.filter((e) => e.tipPct > 0)).toHaveLength(2);
    expect(expenses.filter((e) => e.splitMode === 'exact')).toHaveLength(2);
    expect(payments).toHaveLength(4);
    expect(findSplitMismatches(expenses, shares)).toHaveLength(0);

    const balances = computeBalances(members, expenses, shares, payments);
    const sumBalances = balances.reduce((acc, b) => acc + Math.round(b.balance * 100), 0);
    expect(sumBalances).toBe(0);
    expect(isKittySettled(balances)).toBe(false);

    const pairwise = computePairwiseDebts(members, expenses, shares, payments);
    const simplified = simplifyDebts(members, balances);
    expect(pairwise).toHaveLength(11);
    expect(simplified).toHaveLength(5);
  });
});
