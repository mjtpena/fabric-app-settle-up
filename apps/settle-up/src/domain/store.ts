import type { DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';
import { PermissionError, RuleError } from './errors';

import { limits, type Expense, type Kitty, type Member, type Payment, type Schema, type Share, type SplitMode } from '../model';
import { computeBaseAmount, computeSplit, roundCents, type SplitInput } from './rules';

export interface KittySnapshot {
  kitty: Kitty | null;
  kitties: Kitty[];
  members: Member[];
  expenses: Expense[];
  shares: Share[];
  payments: Payment[];
}

export async function loadKittyData(store: DataStore<Schema>): Promise<KittySnapshot> {
  const [kitties, members, expenses, shares, payments] = await Promise.all([
    store.repo('Kitty').list(),
    store.repo('Member').list(),
    store.repo('Expense').list(),
    store.repo('Share').list(),
    store.repo('Payment').list(),
  ]);

  const kitty = kitties[0] ?? null;
  if (!kitty) {
    return { kitty: null, kitties: [], members: [], expenses: [], shares: [], payments: [] };
  }

  return {
    kitty,
    kitties,
    members: members.filter((m) => m.kittyId === kitty.id),
    expenses: expenses
      .filter((e) => e.kittyId === kitty.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    shares: shares.filter((s) => s.kittyId === kitty.id),
    payments: payments
      .filter((p) => p.kittyId === kitty.id)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
  };
}

export interface AddExpenseInput {
  kitty: Kitty;
  title: string;
  paidById: string;
  amount: number;
  currency: string;
  fxRate: number;
  tipPct: number;
  splitMode: SplitMode;
  occurredAt: string;
  splits: SplitInput[];
}

export async function addExpense(
  store: DataStore<Schema>,
  actor: Person,
  input: AddExpenseInput,
): Promise<Expense> {
  if (input.kitty.closed) {
    throw new RuleError('This kitty is closed and cannot accept new expenses.');
  }
  const title = input.title.trim();
  if (title.length < limits.expenseTitle.min || title.length > limits.expenseTitle.max) {
    throw new RuleError(`Title must be between ${limits.expenseTitle.min} and ${limits.expenseTitle.max} characters.`);
  }
  const currency = input.currency.trim().toUpperCase();
  if (!currency || currency.length > limits.currency.max) {
    throw new RuleError('Currency code must be 1–3 letters.');
  }

  const base = computeBaseAmount(input.amount, input.tipPct, input.fxRate);
  const computedShares = computeSplit(base, input.splitMode, input.splits);

  const expense = await store.repo('Expense').create({
    kittyId: input.kitty.id,
    ownerSub: input.kitty.ownerSub,
    title,
    paidById: input.paidById,
    amount: roundCents(input.amount),
    currency,
    fxRate: input.fxRate,
    tipPct: input.tipPct,
    splitMode: input.splitMode,
    occurredAt: input.occurredAt,
    createdBySub: actor.sub,
  });

  const shareRepo = store.repo('Share');
  for (const s of computedShares) {
    await shareRepo.create({
      expenseId: expense.id,
      kittyId: input.kitty.id,
      ownerSub: input.kitty.ownerSub,
      memberId: s.memberId,
      weight: s.weight,
      owed: s.owed,
      createdBySub: actor.sub,
    });
  }

  return expense;
}

/**
 * Rule 4: Changing FX rate on an expense re-splits that expense only.
 */
export async function updateExpenseFx(
  store: DataStore<Schema>,
  actor: Person,
  kitty: Kitty,
  expense: Expense,
  existingShares: Share[],
  newFxRate: number,
): Promise<void> {
  if (kitty.closed) {
    throw new RuleError('This kitty is closed.');
  }
  if (actor.sub !== expense.createdBySub && actor.sub !== kitty.ownerSub && !actor.isAdmin) {
    throw new PermissionError('Only the expense creator or kitty owner can change its FX rate.');
  }
  if (!Number.isFinite(newFxRate) || newFxRate <= 0) {
    throw new RuleError('FX rate must be greater than zero.');
  }

  const newBase = computeBaseAmount(expense.amount, expense.tipPct, newFxRate);
  const mode: SplitMode = expense.splitMode === 'exact' ? 'shares' : expense.splitMode;
  const resplit = computeSplit(
    newBase,
    mode,
    existingShares.map((s) => ({ memberId: s.memberId, weight: s.weight })),
  );

  await store.repo('Expense').update(expense.id, { fxRate: newFxRate });
  const shareRepo = store.repo('Share');
  for (let i = 0; i < existingShares.length; i++) {
    await shareRepo.update(existingShares[i].id, { owed: resplit[i].owed });
  }
}

export async function deleteExpense(
  store: DataStore<Schema>,
  actor: Person,
  kitty: Kitty,
  expense: Expense,
  existingShares: Share[],
): Promise<void> {
  if (kitty.closed) {
    throw new RuleError('This kitty is closed.');
  }
  if (actor.sub !== expense.createdBySub && actor.sub !== kitty.ownerSub && !actor.isAdmin) {
    throw new PermissionError('Only the expense creator or kitty owner can delete this expense.');
  }
  const shareRepo = store.repo('Share');
  for (const s of existingShares) {
    await shareRepo.remove(s.id);
  }
  await store.repo('Expense').remove(expense.id);
}

export interface RecordPaymentInput {
  kitty: Kitty;
  fromId: string;
  toId: string;
  amount: number;
  reference?: string;
  paidAt: string;
}

export async function recordPayment(
  store: DataStore<Schema>,
  actor: Person,
  input: RecordPaymentInput,
): Promise<Payment> {
  if (input.kitty.closed) {
    throw new RuleError('This kitty is closed and cannot accept new payments.');
  }
  if (input.fromId === input.toId) {
    throw new RuleError('Payer and recipient must be different members.');
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new RuleError('Payment amount must be greater than zero.');
  }
  const ref = input.reference?.trim() || null;
  if (ref && ref.length > limits.reference.max) {
    throw new RuleError(`Reference must be at most ${limits.reference.max} characters.`);
  }

  return store.repo('Payment').create({
    kittyId: input.kitty.id,
    ownerSub: input.kitty.ownerSub,
    fromId: input.fromId,
    toId: input.toId,
    amount: roundCents(input.amount),
    reference: ref,
    paidAt: input.paidAt,
    createdBySub: actor.sub,
  });
}

export async function toggleKittyClosed(
  store: DataStore<Schema>,
  actor: Person,
  kitty: Kitty,
  closed: boolean,
): Promise<Kitty> {
  if (actor.sub !== kitty.ownerSub && !actor.isAdmin) {
    throw new PermissionError('Only the kitty owner can open or close the kitty.');
  }
  return store.repo('Kitty').update(kitty.id, { closed });
}

export async function addMember(
  store: DataStore<Schema>,
  actor: Person,
  kitty: Kitty,
  displayName: string,
): Promise<Member> {
  if (actor.sub !== kitty.ownerSub && !actor.isAdmin) {
    throw new PermissionError('Only the kitty owner can add members.');
  }
  const name = displayName.trim();
  if (name.length < limits.displayName.min || name.length > limits.displayName.max) {
    throw new RuleError(`Name must be between ${limits.displayName.min} and ${limits.displayName.max} characters.`);
  }
  return store.repo('Member').create({
    kittyId: kitty.id,
    ownerSub: kitty.ownerSub,
    memberSub: null,
    displayName: name,
  });
}
