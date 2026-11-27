import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Button,
  ErrorPanel,
  Field,
  PageHeader,
  Section,
  Select,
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

import { computeBalances, computeBaseAmount, formatMoney } from '../domain/rules';
import { loadKittyData } from '../domain/store';
import type { Schema } from '../model';

export function StatementPage() {
  const { store } = useApp<Schema>();
  const load = useCallback(() => loadKittyData(store), [store]);
  const state = useAsync(load, [load]);
  const [selectedId, setSelectedId] = useState('');

  const kitty = state.data?.kitty ?? null;
  const members = state.data?.members ?? [];
  const expenses = state.data?.expenses ?? [];
  const shares = state.data?.shares ?? [];
  const payments = state.data?.payments ?? [];
  const currency = kitty?.baseCurrency ?? 'AUD';

  const memberId = selectedId || members[0]?.id || '';
  const member = members.find((m) => m.id === memberId) ?? null;

  const balances = useMemo(
    () => computeBalances(members, expenses, shares, payments),
    [members, expenses, shares, payments],
  );
  const memberBalance = balances.find((b) => b.memberId === memberId) ?? null;
  const expenseById = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);

  const memberShares = useMemo(() => shares.filter((s) => s.memberId === memberId), [shares, memberId]);
  const memberPaid = useMemo(() => expenses.filter((e) => e.paidById === memberId), [expenses, memberId]);

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Statement"
          meta={member ? `Personal ledger for ${member.displayName}` : undefined}
          actions={
            <Button variant="secondary" onClick={() => window.print()}>
              Print statement
            </Button>
          }
        />

        {state.loading && !state.data ? (
          <Skeleton className="h-64 w-full" />
        ) : state.error ? (
          <ErrorPanel error={state.error} onRetry={state.reload} />
        ) : (
          <>
            <div className="max-w-xs">
              <Field label="Select member" htmlFor="stmt-member">
                <Select id="stmt-member" value={memberId} onChange={(e) => setSelectedId(e.target.value)}>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {memberBalance && (
              <StatStrip>
                <Stat label="Paid out" value={formatMoney(memberBalance.paid, currency)} />
                <Stat label="Share owed" value={formatMoney(memberBalance.owed, currency)} />
                <Stat
                  label="Payments net"
                  value={formatMoney(memberBalance.paymentsOut - memberBalance.paymentsIn, currency)}
                />
                <Stat
                  label="Net balance"
                  value={`${memberBalance.balance > 0 ? '+' : ''}${formatMoney(memberBalance.balance, currency)}`}
                />
              </StatStrip>
            )}

            <Section title={`Expenses paid by ${member?.displayName ?? 'member'}`}>
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Date</Th>
                      <Th>Expense</Th>
                      <Th numeric>Base ({currency})</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {memberPaid.map((e) => (
                      <Tr key={e.id}>
                        <Td className="font-mono text-xs text-muted">{e.occurredAt.slice(0, 10)}</Td>
                        <Td>{e.title}</Td>
                        <Td numeric>{formatMoney(computeBaseAmount(e.amount, e.tipPct, e.fxRate), currency)}</Td>
                      </Tr>
                    ))}
                    {memberPaid.length === 0 && (
                      <Tr>
                        <Td colSpan={3} className="text-center text-muted">
                          No expenses paid directly.
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>

            <Section title={`Shares owed by ${member?.displayName ?? 'member'}`}>
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Expense</Th>
                      <Th numeric>Weight</Th>
                      <Th numeric>Owed ({currency})</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {memberShares.map((s) => (
                      <Tr key={s.id}>
                        <Td>{expenseById.get(s.expenseId)?.title ?? s.expenseId}</Td>
                        <Td numeric>{s.weight}</Td>
                        <Td numeric>{formatMoney(s.owed, currency)}</Td>
                      </Tr>
                    ))}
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
