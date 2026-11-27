import { useAsync, usePolling } from '@x10/shared/lib';
import { AdminOnly, AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  ErrorPanel,
  Field,
  InlineError,
  Input,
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

import { computeBalances, formatMoney, isKittySettled, simplifyDebts } from '../domain/rules';
import { addMember, loadKittyData, recordPayment, toggleKittyClosed } from '../domain/store';
import type { Schema } from '../model';

export function SettlePage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadKittyData(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const kitty = state.data?.kitty ?? null;
  const members = state.data?.members ?? [];
  const expenses = state.data?.expenses ?? [];
  const shares = state.data?.shares ?? [];
  const payments = state.data?.payments ?? [];
  const currency = kitty?.baseCurrency ?? 'AUD';

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const balances = useMemo(
    () => computeBalances(members, expenses, shares, payments),
    [members, expenses, shares, payments],
  );
  const simplified = useMemo(() => simplifyDebts(members, balances), [members, balances]);
  const settled = useMemo(() => isKittySettled(balances), [balances]);

  const effectiveFrom = fromId || simplified[0]?.fromId || members[1]?.id || '';
  const effectiveTo = toId || simplified[0]?.toId || members[0]?.id || '';

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitty) return;
    setError(null);
    setBusy(true);
    try {
      await recordPayment(store, me, {
        kitty,
        fromId: effectiveFrom,
        toId: effectiveTo,
        amount: Number(amount),
        reference,
        paidAt: new Date().toISOString().slice(0, 10),
      });
      setAmount('');
      setReference('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickFill = (fId: string, tId: string, amt: number) => {
    setFromId(fId);
    setToId(tId);
    setAmount(amt.toFixed(2));
    setReference(`SETTLE-${new Date().toISOString().slice(5, 10).replace('-', '')}`);
  };

  const handleToggleClosed = async () => {
    if (!kitty) return;
    setError(null);
    setBusy(true);
    try {
      await toggleKittyClosed(store, me, kitty, !kitty.closed);
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitty || !newMemberName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await addMember(store, me, kitty, newMemberName);
      setNewMemberName('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Settle"
          meta={kitty ? `${kitty.kittyName} · ${simplified.length} transfers remaining` : undefined}
          actions={
            <AdminOnly>
              {kitty && (
                <Button variant="secondary" onClick={handleToggleClosed} disabled={busy}>
                  {kitty.closed ? 'Reopen kitty' : 'Close kitty'}
                </Button>
              )}
            </AdminOnly>
          }
        />

        {state.loading && !state.data ? (
          <Skeleton className="h-64 w-full" />
        ) : state.error ? (
          <ErrorPanel error={state.error} onRetry={state.reload} />
        ) : (
          <>
            <StatStrip>
              <Stat label="Transfers left" value={String(simplified.length)} />
              <Stat label="Payments recorded" value={String(payments.length)} />
              <Stat
                label="Total settled"
                value={formatMoney(
                  payments.reduce((a, p) => a + p.amount, 0),
                  currency,
                )}
              />
              <Stat label="State" value={settled ? 'All settled' : kitty?.closed ? 'Closed' : 'Open'} />
            </StatStrip>

            <Section title="Suggested minimal transfers">
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>From</Th>
                      <Th>To</Th>
                      <Th numeric>Amount</Th>
                      <Th>Action</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {simplified.map((t) => (
                      <Tr key={t.id}>
                        <Td className="font-medium">{memberById.get(t.fromId)?.displayName ?? t.fromId}</Td>
                        <Td>{memberById.get(t.toId)?.displayName ?? t.toId}</Td>
                        <Td numeric className="font-semibold">
                          {formatMoney(t.amount, currency)}
                        </Td>
                        <Td>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleQuickFill(t.fromId, t.toId, t.amount)}
                            disabled={kitty?.closed}
                          >
                            Fill payment
                          </Button>
                        </Td>
                      </Tr>
                    ))}
                    {simplified.length === 0 && (
                      <Tr>
                        <Td colSpan={4} className="text-center text-muted">
                          Every member is settled up.
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>

            <Section title="Record a payment">
              <form onSubmit={handleRecordPayment} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                  <Field label="From (debtor)" htmlFor="pay-from">
                    <Select id="pay-from" value={effectiveFrom} onChange={(e) => setFromId(e.target.value)}>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="To (creditor)" htmlFor="pay-to">
                    <Select id="pay-to" value={effectiveTo} onChange={(e) => setToId(e.target.value)}>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={`Amount (${currency})`} htmlFor="pay-amount">
                    <Input
                      id="pay-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      required
                    />
                  </Field>
                  <Field label="Payment reference" htmlFor="pay-ref">
                    <Input
                      id="pay-ref"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="e.g. OSKO-9912"
                    />
                  </Field>
                </div>
                {error && <InlineError error={error} />}
                <div className="flex justify-end">
                  <Button type="submit" disabled={busy || kitty?.closed}>
                    {busy ? 'Recording…' : 'Record payment'}
                  </Button>
                </div>
              </form>
            </Section>

            <Section title="Payment history">
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Date</Th>
                      <Th>From</Th>
                      <Th>To</Th>
                      <Th>Reference</Th>
                      <Th numeric>Amount</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <Tr key={p.id}>
                        <Td className="font-mono text-xs text-muted">{p.paidAt.slice(0, 10)}</Td>
                        <Td>{memberById.get(p.fromId)?.displayName ?? '—'}</Td>
                        <Td>{memberById.get(p.toId)?.displayName ?? '—'}</Td>
                        <Td>
                          {p.reference ? (
                            <Badge tone="neutral">{p.reference}</Badge>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </Td>
                        <Td numeric className="font-semibold">
                          {formatMoney(p.amount, currency)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>

            <AdminOnly>
              <Section title="Add kitty member">
                <form onSubmit={handleAddMember} className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[220px] flex-1">
                    <Field label="Member name" htmlFor="new-member-name">
                      <Input
                        id="new-member-name"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="e.g. Tessa Ward"
                      />
                    </Field>
                  </div>
                  <Button type="submit" variant="secondary" disabled={busy || !newMemberName.trim()}>
                    Add member
                  </Button>
                </form>
              </Section>
            </AdminOnly>
          </>
        )}
      </div>
    </AppShell>
  );
}
