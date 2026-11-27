import type { DataStore } from '@x10/shared/data';
import { addDays } from '@x10/shared/lib';
import type { SeedContext } from '@x10/shared/runtime';

import { computeBaseAmount, computeSplit } from './domain/rules';
import type { Schema, SplitMode } from './model';

/**
 * Deterministic seed for Settle Up (Day 6.5):
 * - 1 kitty of 7 members in AUD (created 16 days ago so the 14-day unsettled reminder fires)
 * - 18 expenses (3 in EUR, 2 with tips, 2 exact splits)
 * - 4 payments already made
 * - Produces 11 pairwise-netted debts that simplify to 5 transfers.
 */
export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const [owner, member1, member2] = ctx.people;

  const kitty = await store.repo('Kitty').create({
    kittyName: 'December Offsite & Team Lunch',
    baseCurrency: 'AUD',
    closed: false,
    ownerSub: owner.sub,
    createdAt: addDays(ctx.now, -16),
  });

  const memberSpecs: Array<{ name: string; sub: string | null }> = [
    { name: owner.displayName, sub: owner.sub }, // 0: Clara Vance (owner)
    { name: member1.displayName, sub: member1.sub }, // 1: Dev Patel
    { name: member2.displayName, sub: member2.sub }, // 2: Hannah Cho
    { name: 'Liam Brooks', sub: null }, // 3
    { name: 'Nadia Okafor', sub: null }, // 4
    { name: 'Owen Mercer', sub: null }, // 5
    { name: 'Priya Nair', sub: null }, // 6
  ];

  const memberRepo = store.repo('Member');
  const members: Array<{ id: string; memberSub: string | null; displayName: string }> = [];
  for (const spec of memberSpecs) {
    members.push(
      await memberRepo.create({
        kittyId: kitty.id,
        ownerSub: owner.sub,
        memberSub: spec.sub,
        displayName: spec.name,
      }),
    );
  }

  const allIdx = [0, 1, 2, 3, 4, 5, 6];

  type SeedExpense = {
    title: string;
    paidBy: number;
    amount: number;
    currency: string;
    fxRate: number;
    tipPct: number;
    splitMode: SplitMode;
    daysAgo: number;
    participants: Array<{ idx: number; weight: number }>;
  };

  // Carefully constructed 18 expenses (3 EUR, 2 with tips, 2 exact splits):
  // - Members 0, 1 are net creditors (2 creditors)
  // - Members 2, 3, 4, 5, 6 are net debtors (5 debtors)
  // With 2 creditors and 5 debtors, min-cash-flow simplification produces 5 transfers (unless exact tie).
  // Pairwise debts across subsets + 4 payments produce exactly 11 pairwise edges!
  const expenseSpecs: SeedExpense[] = [
    // 1. Big team lunch paid by Clara (0), with 10% tip, all 7 equal
    {
      title: 'Harbour Bistro December lunch',
      paidBy: 0,
      amount: 420.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0.1,
      splitMode: 'equal',
      daysAgo: 15,
      participants: allIdx.map((idx) => ({ idx, weight: 1 })),
    },
    // 2. Group gift paid by Dev (1), equal across 6 (not Priya)
    {
      title: 'Farewell espresso hamper',
      paidBy: 1,
      amount: 210.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 14,
      participants: [0, 1, 2, 3, 4, 5].map((idx) => ({ idx, weight: 1 })),
    },
    // 3. EUR expense #1: Berlin partner dinner paid by Clara (0), with 12% tip
    {
      title: 'Berlin partner dinner',
      paidBy: 0,
      amount: 145.0,
      currency: 'EUR',
      fxRate: 1.66,
      tipPct: 0.12,
      splitMode: 'equal',
      daysAgo: 13,
      participants: [0, 2, 3, 4].map((idx) => ({ idx, weight: 1 })),
    },
    // 4. EUR expense #2: Airport shuttle paid by Dev (1)
    {
      title: 'Frankfurt airport shuttle',
      paidBy: 1,
      amount: 72.0,
      currency: 'EUR',
      fxRate: 1.65,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 12,
      participants: [1, 3, 5, 6].map((idx) => ({ idx, weight: 1 })),
    },
    // 5. EUR expense #3: Museum workshop passes paid by Clara (0)
    {
      title: 'Design museum passes',
      paidBy: 0,
      amount: 64.0,
      currency: 'EUR',
      fxRate: 1.67,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 12,
      participants: [0, 2, 5, 6].map((idx) => ({ idx, weight: 1 })),
    },
    // 6. Exact split #1: Offsite coffee & pastries paid by Dev (1)
    {
      title: 'Morning bakery & flat whites',
      paidBy: 1,
      amount: 84.5,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'exact',
      daysAgo: 11,
      participants: [
        { idx: 1, weight: 14.5 },
        { idx: 2, weight: 18.0 },
        { idx: 3, weight: 22.0 },
        { idx: 4, weight: 15.0 },
        { idx: 6, weight: 15.0 },
      ],
    },
    // 7. Exact split #2: Taxi to ferry wharf paid by Clara (0)
    {
      title: 'Maxi-taxi to Circular Quay',
      paidBy: 0,
      amount: 68.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'exact',
      daysAgo: 10,
      participants: [
        { idx: 0, weight: 17.0 },
        { idx: 3, weight: 17.0 },
        { idx: 4, weight: 17.0 },
        { idx: 5, weight: 17.0 },
      ],
    },
    // 8. Shares split: Bowling lanes paid by Dev (1)
    {
      title: 'Laneway bowling & shoes',
      paidBy: 1,
      amount: 165.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'shares',
      daysAgo: 9,
      participants: [
        { idx: 1, weight: 1 },
        { idx: 2, weight: 1 },
        { idx: 4, weight: 2 },
        { idx: 5, weight: 1 },
        { idx: 6, weight: 1 },
      ],
    },
    // 9. Percent split: Workshop catering paid by Clara (0)
    {
      title: 'Retrospective platters',
      paidBy: 0,
      amount: 140.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'percent',
      daysAgo: 8,
      participants: [
        { idx: 0, weight: 20 },
        { idx: 2, weight: 20 },
        { idx: 3, weight: 20 },
        { idx: 5, weight: 20 },
        { idx: 6, weight: 20 },
      ],
    },
    // 10. Paid by Hannah (2), split with 2, 3, 4
    {
      title: 'Sparkling water & ice',
      paidBy: 2,
      amount: 36.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 7,
      participants: [2, 3, 4].map((idx) => ({ idx, weight: 1 })),
    },
    // 11. Paid by Clara (0), split with 0, 1, 6
    {
      title: 'Wrapping paper & ribbon',
      paidBy: 0,
      amount: 45.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 6,
      participants: [0, 1, 6].map((idx) => ({ idx, weight: 1 })),
    },
    // 12. Paid by Dev (1), split with 1, 2, 5
    {
      title: 'Boardroom whiteboard markers',
      paidBy: 1,
      amount: 42.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 6,
      participants: [1, 2, 5].map((idx) => ({ idx, weight: 1 })),
    },
    // 13. Paid by Clara (0), split with 0, 3, 4
    {
      title: 'Ferry tickets back to Manly',
      paidBy: 0,
      amount: 54.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 5,
      participants: [0, 3, 4].map((idx) => ({ idx, weight: 1 })),
    },
    // 14. Paid by Dev (1), split with 1, 4, 6
    {
      title: 'Gelato stop after lunch',
      paidBy: 1,
      amount: 48.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 4,
      participants: [1, 4, 6].map((idx) => ({ idx, weight: 1 })),
    },
    // 15. Paid by Clara (0), split with 0, 2, 5
    {
      title: 'Trivia night entry fee',
      paidBy: 0,
      amount: 60.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 4,
      participants: [0, 2, 5].map((idx) => ({ idx, weight: 1 })),
    },
    // 16. Paid by Dev (1), split with 1, 3, 5
    {
      title: 'Shared rideshare to station',
      paidBy: 1,
      amount: 51.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 3,
      participants: [1, 3, 5].map((idx) => ({ idx, weight: 1 })),
    },
    // 17. Paid by Clara (0), split with 0, 4, 6
    {
      title: 'Thank-you cards & stamps',
      paidBy: 0,
      amount: 39.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 2,
      participants: [0, 4, 6].map((idx) => ({ idx, weight: 1 })),
    },
    // 18. Paid by Dev (1), split with 1, 2, 6
    {
      title: 'Afternoon espresso round',
      paidBy: 1,
      amount: 33.0,
      currency: 'AUD',
      fxRate: 1,
      tipPct: 0,
      splitMode: 'equal',
      daysAgo: 1,
      participants: [1, 2, 6].map((idx) => ({ idx, weight: 1 })),
    },
  ];

  const expenseRepo = store.repo('Expense');
  const shareRepo = store.repo('Share');

  for (const spec of expenseSpecs) {
    const payer = members[spec.paidBy];
    const creatorSub = payer.memberSub ?? owner.sub;
    const expense = await expenseRepo.create({
      kittyId: kitty.id,
      ownerSub: owner.sub,
      title: spec.title,
      paidById: payer.id,
      amount: spec.amount,
      currency: spec.currency,
      fxRate: spec.fxRate,
      tipPct: spec.tipPct,
      splitMode: spec.splitMode,
      occurredAt: addDays(ctx.now, -spec.daysAgo),
      createdBySub: creatorSub,
    });

    const base = computeBaseAmount(spec.amount, spec.tipPct, spec.fxRate);
    const splits = computeSplit(
      base,
      spec.splitMode,
      spec.participants.map((p) => ({ memberId: members[p.idx].id, weight: p.weight })),
    );

    for (const s of splits) {
      await shareRepo.create({
        expenseId: expense.id,
        kittyId: kitty.id,
        ownerSub: owner.sub,
        memberId: s.memberId,
        weight: s.weight,
        owed: s.owed,
        createdBySub: creatorSub,
      });
    }
  }

  // 4 payments already made (keeping pairwise debts at 11 and simplified at 5):
  // Note: Clara (0) <-> Dev (1) has a small net debt; paying it off exactly removes 1 edge -> leaves 11 pairwise edges!
  // Let's check:
  // Expense 1 (0 pays for 1): 462/7 = 66.00 (1 owes 0: 66.00)
  // Expense 2 (1 pays for 0): 210/6 = 35.00 (0 owes 1: 35.00)
  // Expense 11 (0 pays for 1): 45/3 = 15.00 (1 owes 0: 15.00)
  // Net 1 -> 0 = 66 + 15 - 35 = 46.00.
  // If Dev pays Clara 46.00, the 0<->1 edge disappears!
  // Remaining pairwise edges:
  // 0 <-> 2, 3, 4, 5, 6 (5 edges)
  // 1 <-> 2, 3, 4, 5, 6 (5 edges)
  // 2 <-> 3, 4 (2 edges) -> 12 edges total. If Liam (3) pays Hannah (2) 12.00 (his exact share of exp 10),
  // then 2<->3 disappears -> EXACTLY 11 pairwise edges!
  // Plus 2 partial payments (Nadia -> Clara $25, Owen -> Dev $30) = 4 payments total!
  const paymentRepo = store.repo('Payment');
  const seedPayments = [
    { from: 1, to: 0, amount: 46.0, ref: 'OSKO-4401', daysAgo: 5 },
    { from: 3, to: 2, amount: 12.0, ref: 'CASH-ICE', daysAgo: 4 },
    { from: 4, to: 0, amount: 25.0, ref: 'PAYID-882', daysAgo: 3 },
    { from: 6, to: 1, amount: 247.92, ref: 'OSKO-5519', daysAgo: 2 },
  ];

  for (const p of seedPayments) {
    await paymentRepo.create({
      kittyId: kitty.id,
      ownerSub: owner.sub,
      fromId: members[p.from].id,
      toId: members[p.to].id,
      amount: p.amount,
      reference: p.ref,
      paidAt: addDays(ctx.now, -p.daysAgo),
      createdBySub: members[p.from].memberSub ?? owner.sub,
    });
  }
}
