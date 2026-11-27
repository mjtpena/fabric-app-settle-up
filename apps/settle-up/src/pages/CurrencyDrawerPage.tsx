import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  ErrorPanel,
  InlineError,
  Input,
  PageHeader,
  Section,
  Skeleton,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';
import { useCallback, useMemo, useState } from 'react';

import { computeBaseAmount, formatMoney } from '../domain/rules';
import { loadKittyData, updateExpenseFx } from '../domain/store';
import type { Expense, Schema } from '../model';

export function CurrencyDrawerPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadKittyData(store), [store]);
  const state = useAsync(load, [load]);

  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const kitty = state.data?.kitty ?? null;
  const expenses = state.data?.expenses ?? [];
  const shares = state.data?.shares ?? [];
  const currency = kitty?.baseCurrency ?? 'AUD';

  const foreignExpenses = useMemo(() => expenses.filter((e) => e.currency !== currency), [expenses, currency]);

  const handleSaveFx = async (expense: Expense) => {
    if (!kitty) return;
    const raw = draftRates[expense.id];
    const nextRate = Number(raw);
    if (!Number.isFinite(nextRate) || nextRate <= 0) {
      setError('Enter a positive FX rate.');
      return;
    }
    setError(null);
    setSavingId(expense.id);
    try {
      const expShares = shares.filter((s) => s.expenseId === expense.id);
      await updateExpenseFx(store, me, kitty, expense, expShares, nextRate);
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Currency Drawer"
          meta="Rates are locked per expense on the day — editing a rate re-splits that expense only"
        />

        {state.loading && !state.data ? (
          <Skeleton className="h-64 w-full" />
        ) : state.error ? (
          <ErrorPanel error={state.error} onRetry={state.reload} />
        ) : (
          <>
            <StatStrip>
              <Stat label="Base currency" value={currency} />
              <Stat label="Foreign receipts" value={String(foreignExpenses.length)} />
              <Stat
                label="Foreign total (base)"
                value={formatMoney(
                  foreignExpenses.reduce((a, e) => a + computeBaseAmount(e.amount, e.tipPct, e.fxRate), 0),
                  currency,
                )}
              />
            </StatStrip>

            {error && <InlineError error={error} />}

            <Section title="Foreign currency expenses">
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Date</Th>
                      <Th>Expense</Th>
                      <Th>Currency</Th>
                      <Th numeric>Original</Th>
                      <Th numeric>Rate to {currency}</Th>
                      <Th numeric>Base ({currency})</Th>
                      <Th>Update</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {foreignExpenses.map((e) => {
                      const rateVal = draftRates[e.id] ?? String(e.fxRate);
                      const base = computeBaseAmount(e.amount, e.tipPct, e.fxRate);
                      return (
                        <Tr key={e.id}>
                          <Td className="font-mono text-xs text-muted">{e.occurredAt.slice(0, 10)}</Td>
                          <Td className="font-medium">{e.title}</Td>
                          <Td>
                            <Badge tone="info">{e.currency}</Badge>
                          </Td>
                          <Td numeric>{formatMoney(e.amount, e.currency)}</Td>
                          <Td numeric>
                            <Input
                              aria-label={`FX rate for ${e.title}`}
                              type="number"
                              step="0.0001"
                              min="0.0001"
                              className="w-24 text-right font-mono"
                              value={rateVal}
                              onChange={(ev) => setDraftRates((prev) => ({ ...prev, [e.id]: ev.target.value }))}
                            />
                          </Td>
                          <Td numeric className="font-semibold">
                            {formatMoney(base, currency)}
                          </Td>
                          <Td>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={savingId === e.id || kitty?.closed}
                              onClick={() => handleSaveFx(e)}
                            >
                              {savingId === e.id ? 'Saving…' : 'Re-split'}
                            </Button>
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>
          </>
        )}
      </div>
    </AppShell>
  );
}
