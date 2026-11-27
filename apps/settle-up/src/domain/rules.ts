import { RuleError } from './errors';

import type { Expense, Member, Payment, Share, SplitMode } from '../model';
import { EXACT_TOLERANCE, PERCENT_TOLERANCE, PERCENT_TOTAL, SETTLED_EPSILON } from './config';

export interface SplitInput {
  memberId: string;
  weight: number;
}

export interface SplitResult {
  memberId: string;
  weight: number;
  owed: number;
}

export interface MemberBalance {
  memberId: string;
  displayName: string;
  paid: number;
  owed: number;
  paymentsOut: number;
  paymentsIn: number;
  balance: number;
}

export interface Transfer {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Rule 1 & 4: Compute base currency amount from expense amount, tipPct (e.g. 0.1 for 10%), and stored fxRate.
 */
export function computeBaseAmount(amount: number, tipPct: number, fxRate: number): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new RuleError('Expense amount must be greater than zero.');
  }
  if (!Number.isFinite(tipPct) || tipPct < 0) {
    throw new RuleError('Tip percentage cannot be negative.');
  }
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw new RuleError('FX rate must be greater than zero.');
  }
  return roundCents(amount * (1 + tipPct) * fxRate);
}

/**
 * Rule 1: Split base amount across participants using largest remainder method so Σ owed = base exactly.
 */
export function computeSplit(baseAmount: number, splitMode: SplitMode, inputs: SplitInput[]): SplitResult[] {
  const baseCents = Math.round(baseAmount * 100);
  if (baseCents <= 0) {
    throw new RuleError('Base amount must be greater than zero.');
  }
  if (inputs.length === 0) {
    throw new RuleError('At least one member must participate in the split.');
  }

  for (const item of inputs) {
    if (!Number.isFinite(item.weight) || item.weight < 0) {
      throw new RuleError('Split weights cannot be negative.');
    }
  }

  if (splitMode === 'percent') {
    const sumPct = inputs.reduce((acc, i) => acc + i.weight, 0);
    if (Math.abs(sumPct - PERCENT_TOTAL) > PERCENT_TOLERANCE) {
      throw new RuleError(`Percent weights must total ${PERCENT_TOTAL}% (currently ${roundCents(sumPct)}%).`);
    }
  }

  if (splitMode === 'exact') {
    const sumExact = inputs.reduce((acc, i) => acc + i.weight, 0);
    if (Math.abs(sumExact - baseAmount) > EXACT_TOLERANCE) {
      throw new RuleError(
        `Exact amounts must total ${baseAmount.toFixed(2)} (currently ${sumExact.toFixed(2)}).`,
      );
    }
    // Allocate exact cents with largest-remainder safeguard for sub-cent float noise
    const exactCents = inputs.map((i) => Math.floor(i.weight * 100 + 1e-9));
    let remainder = baseCents - exactCents.reduce((a, b) => a + b, 0);
    const remainders = inputs.map((i, idx) => ({
      idx,
      frac: i.weight * 100 - exactCents[idx],
    }));
    remainders.sort((a, b) => b.frac - a.frac || a.idx - b.idx);
    for (let k = 0; k < Math.abs(remainder); k++) {
      const target = remainders[k % remainders.length].idx;
      exactCents[target] += remainder > 0 ? 1 : -1;
    }
    return inputs.map((item, idx) => ({
      memberId: item.memberId,
      weight: roundCents(item.weight),
      owed: exactCents[idx] / 100,
    }));
  }

  const effectiveWeights = splitMode === 'equal' ? inputs.map(() => 1) : inputs.map((i) => i.weight);
  const totalWeight = effectiveWeights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    throw new RuleError('Total split weight must be greater than zero.');
  }

  const rawCents = effectiveWeights.map((w) => (baseCents * w) / totalWeight);
  const floorCents = rawCents.map((c) => Math.floor(c + 1e-9));
  const remaining = baseCents - floorCents.reduce((a, b) => a + b, 0);

  const ranked = rawCents.map((c, idx) => ({
    idx,
    frac: c - floorCents[idx],
  }));
  ranked.sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < remaining; i++) {
    floorCents[ranked[i].idx] += 1;
  }

  return inputs.map((item, idx) => ({
    memberId: item.memberId,
    weight: splitMode === 'equal' ? 1 : item.weight,
    owed: floorCents[idx] / 100,
  }));
}

/**
 * Rule 2: balance[m] = Σ paid by m − Σ owed by m + Σ payments out − Σ payments in.
 * Sum of all balances is exactly zero when every expense's shares sum to its base amount.
 */
export function computeBalances(
  members: Member[],
  expenses: Expense[],
  shares: Share[],
  payments: Payment[],
): MemberBalance[] {
  const paidCents = new Map<string, number>();
  const owedCents = new Map<string, number>();
  const payOutCents = new Map<string, number>();
  const payInCents = new Map<string, number>();

  for (const m of members) {
    paidCents.set(m.id, 0);
    owedCents.set(m.id, 0);
    payOutCents.set(m.id, 0);
    payInCents.set(m.id, 0);
  }

  for (const e of expenses) {
    const base = computeBaseAmount(e.amount, e.tipPct, e.fxRate);
    paidCents.set(e.paidById, (paidCents.get(e.paidById) ?? 0) + Math.round(base * 100));
  }

  for (const s of shares) {
    owedCents.set(s.memberId, (owedCents.get(s.memberId) ?? 0) + Math.round(s.owed * 100));
  }

  for (const p of payments) {
    const cents = Math.round(p.amount * 100);
    payOutCents.set(p.fromId, (payOutCents.get(p.fromId) ?? 0) + cents);
    payInCents.set(p.toId, (payInCents.get(p.toId) ?? 0) + cents);
  }

  return members.map((m) => {
    const paid = (paidCents.get(m.id) ?? 0) / 100;
    const owed = (owedCents.get(m.id) ?? 0) / 100;
    const paymentsOut = (payOutCents.get(m.id) ?? 0) / 100;
    const paymentsIn = (payInCents.get(m.id) ?? 0) / 100;
    const balanceCents =
      (paidCents.get(m.id) ?? 0) -
      (owedCents.get(m.id) ?? 0) +
      (payOutCents.get(m.id) ?? 0) -
      (payInCents.get(m.id) ?? 0);
    return {
      memberId: m.id,
      displayName: m.displayName,
      paid,
      owed,
      paymentsOut,
      paymentsIn,
      balance: balanceCents / 100,
    };
  });
}

/**
 * Rule 3 ("before" count): Pairwise-netted debts from expenses and payments.
 * For each expense, each sharer owes the payer `share.owed`. Each payment from A to B reduces A->B debt.
 * Net each unordered pair {i, j} so at most one directed edge exists between any two members.
 */
export function computePairwiseDebts(
  members: Member[],
  expenses: Expense[],
  shares: Share[],
  payments: Payment[],
): Transfer[] {
  const indexById = new Map<string, number>();
  members.forEach((m, idx) => indexById.set(m.id, idx));

  const expenseById = new Map<string, Expense>();
  for (const e of expenses) expenseById.set(e.id, e);

  // Directed debt ledger in cents: key = `${lowIdx}:${highIdx}`, positive means lowIdx owes highIdx
  const netCents = new Map<string, number>();

  const addDebt = (fromId: string, toId: string, cents: number) => {
    if (fromId === toId || cents === 0) return;
    const fi = indexById.get(fromId);
    const ti = indexById.get(toId);
    if (fi === undefined || ti === undefined) return;
    if (fi < ti) {
      const key = `${fi}:${ti}`;
      netCents.set(key, (netCents.get(key) ?? 0) + cents);
    } else {
      const key = `${ti}:${fi}`;
      netCents.set(key, (netCents.get(key) ?? 0) - cents);
    }
  };

  for (const s of shares) {
    const exp = expenseById.get(s.expenseId);
    if (!exp) continue;
    addDebt(s.memberId, exp.paidById, Math.round(s.owed * 100));
  }

  for (const p of payments) {
    // Payment from A to B reduces A's debt to B (equivalent to adding debt B -> A)
    addDebt(p.toId, p.fromId, Math.round(p.amount * 100));
  }

  const transfers: Transfer[] = [];
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const cents = netCents.get(`${i}:${j}`) ?? 0;
      if (Math.abs(cents) < 1) continue;
      if (cents > 0) {
        transfers.push({
          id: `raw-${members[i].id}-${members[j].id}`,
          fromId: members[i].id,
          toId: members[j].id,
          amount: cents / 100,
        });
      } else {
        transfers.push({
          id: `raw-${members[j].id}-${members[i].id}`,
          fromId: members[j].id,
          toId: members[i].id,
          amount: -cents / 100,
        });
      }
    }
  }

  transfers.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
  return transfers;
}

/**
 * Rule 3 (min-cash-flow): Repeatedly pair the largest creditor with the largest debtor
 * and transfer min(|a|, |b|). At most n - 1 transfers; deterministic ties by member order.
 */
export function simplifyDebts(members: Member[], balances: MemberBalance[]): Transfer[] {
  const order = new Map<string, number>();
  members.forEach((m, idx) => order.set(m.id, idx));

  const creditors: Array<{ memberId: string; cents: number; idx: number }> = [];
  const debtors: Array<{ memberId: string; cents: number; idx: number }> = [];

  for (const b of balances) {
    const cents = Math.round(b.balance * 100);
    const idx = order.get(b.memberId) ?? 0;
    if (cents > 0) {
      creditors.push({ memberId: b.memberId, cents, idx });
    } else if (cents < 0) {
      debtors.push({ memberId: b.memberId, cents: -cents, idx });
    }
  }

  const transfers: Transfer[] = [];
  let seq = 0;

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.cents - a.cents || a.idx - b.idx);
    debtors.sort((a, b) => b.cents - a.cents || a.idx - b.idx);

    const cred = creditors[0];
    const debt = debtors[0];
    const amountCents = Math.min(cred.cents, debt.cents);

    if (amountCents > 0) {
      transfers.push({
        id: `sim-${seq++}-${debt.memberId}-${cred.memberId}`,
        fromId: debt.memberId,
        toId: cred.memberId,
        amount: amountCents / 100,
      });
    }

    cred.cents -= amountCents;
    debt.cents -= amountCents;

    if (cred.cents === 0) creditors.shift();
    if (debt.cents === 0) debtors.shift();
  }

  return transfers;
}

/**
 * Rule 5: A kitty is settled when every |balance| < SETTLED_EPSILON (0.005).
 */
export function isKittySettled(balances: MemberBalance[]): boolean {
  return balances.every((b) => Math.abs(b.balance) < SETTLED_EPSILON);
}

/**
 * Detect any expense whose stored shares do not sum to its computed base amount.
 */
export function findSplitMismatches(expenses: Expense[], shares: Share[]): Expense[] {
  const sumByExp = new Map<string, number>();
  for (const s of shares) {
    sumByExp.set(s.expenseId, (sumByExp.get(s.expenseId) ?? 0) + Math.round(s.owed * 100));
  }
  return expenses.filter((e) => {
    const expected = Math.round(computeBaseAmount(e.amount, e.tipPct, e.fxRate) * 100);
    const actual = sumByExp.get(e.id) ?? 0;
    return Math.abs(expected - actual) >= 1;
  });
}

export function formatMoney(amount: number, currency = 'AUD'): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const symbol =
    currency === 'EUR'
      ? '€'
      : currency === 'GBP'
        ? '£'
        : currency === 'JPY'
          ? '¥'
          : currency === 'USD'
            ? 'US$'
            : '$';
  return `${sign}${symbol}${abs.toFixed(2)}`;
}
