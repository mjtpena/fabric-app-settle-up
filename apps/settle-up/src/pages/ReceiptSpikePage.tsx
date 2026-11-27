import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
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

import { DEFAULT_FX_RATES, SUPPORTED_CURRENCIES } from '../domain/config';
import { computeBaseAmount, computeSplit, formatMoney } from '../domain/rules';
import { addExpense, loadKittyData } from '../domain/store';
import type { Schema, SplitMode } from '../model';

export function ReceiptSpikePage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadKittyData(store), [store]);
  const state = useAsync(load, [load]);

  const [title, setTitle] = useState('');
  const [paidById, setPaidById] = useState('');
  const [amount, setAmount] = useState('60');
  const [currency, setCurrency] = useState('AUD');
  const [fxRate, setFxRate] = useState('1');
  const [tipPct, setTipPct] = useState('0');
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kitty = state.data?.kitty ?? null;
  const members = state.data?.members ?? [];
  const expenses = state.data?.expenses ?? [];
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const effectivePayer = paidById || members[0]?.id || '';

  const previewBase = useMemo(() => {
    const a = Number(amount);
    const t = Number(tipPct) / 100;
    const fx = Number(fxRate);
    if (!Number.isFinite(a) || a <= 0 || !Number.isFinite(t) || t < 0 || !Number.isFinite(fx) || fx <= 0) {
      return null;
    }
    return computeBaseAmount(a, t, fx);
  }, [amount, tipPct, fxRate]);

  const previewSplit = useMemo(() => {
    if (!previewBase || members.length === 0) return { rows: [], error: null as string | null };
    try {
      const inputs = members.map((m) => ({
        memberId: m.id,
        weight:
          splitMode === 'equal'
            ? 1
            : Number(weights[m.id] ?? (splitMode === 'percent' ? (100 / members.length).toFixed(2) : '1')),
      }));
      return { rows: computeSplit(previewBase, splitMode, inputs), error: null };
    } catch (err) {
      return { rows: [], error: err instanceof Error ? err.message : String(err) };
    }
  }, [previewBase, members, splitMode, weights]);

  const handleCurrencyChange = (next: string) => {
    setCurrency(next);
    setFxRate(String(DEFAULT_FX_RATES[next] ?? 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitty) return;
    setError(null);
    setSubmitting(true);
    try {
      const splits = members.map((m) => ({
        memberId: m.id,
        weight:
          splitMode === 'equal'
            ? 1
            : Number(weights[m.id] ?? (splitMode === 'percent' ? (100 / members.length).toFixed(2) : '1')),
      }));
      await addExpense(store, me, {
        kitty,
        title,
        paidById: effectivePayer,
        amount: Number(amount),
        currency,
        fxRate: Number(fxRate),
        tipPct: Number(tipPct) / 100,
        splitMode,
        occurredAt: new Date().toISOString().slice(0, 10),
        splits,
      });
      setTitle('');
      setAmount('60');
      setTipPct('0');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const totalBase = useMemo(
    () => expenses.reduce((acc, e) => acc + computeBaseAmount(e.amount, e.tipPct, e.fxRate), 0),
    [expenses],
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Receipt Spike"
          meta={kitty ? `${kitty.kittyName} · Base ${kitty.baseCurrency}` : undefined}
        />

        {state.loading && !state.data ? (
          <Skeleton className="h-64 w-full" />
        ) : state.error ? (
          <ErrorPanel error={state.error} onRetry={state.reload} />
        ) : (
          <>
            <StatStrip>
              <Stat label="Total receipts" value={String(expenses.length)} />
              <Stat label="Total spend" value={formatMoney(totalBase, kitty?.baseCurrency ?? 'AUD')} />
              <Stat
                label="Foreign currency"
                value={String(expenses.filter((e) => e.currency !== kitty?.baseCurrency).length)}
              />
              <Stat label="Kitty" value={kitty?.closed ? 'Closed' : 'Open'} />
            </StatStrip>

            <Section title="Add an expense">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field label="Description" htmlFor="exp-title">
                    <Input
                      id="exp-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Offsite taxi to harbour"
                      required
                    />
                  </Field>
                  <Field label="Paid by" htmlFor="exp-payer">
                    <Select id="exp-payer" value={effectivePayer} onChange={(e) => setPaidById(e.target.value)}>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Split mode" htmlFor="exp-split">
                    <Select
                      id="exp-split"
                      value={splitMode}
                      onChange={(e) => setSplitMode(e.target.value as SplitMode)}
                    >
                      <option value="equal">Equal</option>
                      <option value="shares">Shares</option>
                      <option value="percent">Percent (must total 100)</option>
                      <option value="exact">Exact (must total base)</option>
                    </Select>
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <Field label="Amount" htmlFor="exp-amount">
                    <Input
                      id="exp-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Currency" htmlFor="exp-currency">
                    <Select id="exp-currency" value={currency} onChange={(e) => handleCurrencyChange(e.target.value)}>
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={`FX rate to ${kitty?.baseCurrency ?? 'AUD'}`} htmlFor="exp-fx">
                    <Input
                      id="exp-fx"
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      value={fxRate}
                      onChange={(e) => setFxRate(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Tip %" htmlFor="exp-tip">
                    <Input
                      id="exp-tip"
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={tipPct}
                      onChange={(e) => setTipPct(e.target.value)}
                    />
                  </Field>
                </div>

                {splitMode !== 'equal' && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {members.map((m) => (
                      <Field key={m.id} label={m.displayName} htmlFor={`w-${m.id}`}>
                        <Input
                          id={`w-${m.id}`}
                          type="number"
                          step="0.01"
                          min="0"
                          value={weights[m.id] ?? (splitMode === 'percent' ? (100 / members.length).toFixed(2) : '1')}
                          onChange={(e) => setWeights((prev) => ({ ...prev, [m.id]: e.target.value }))}
                        />
                      </Field>
                    ))}
                  </div>
                )}

                {previewBase !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
                    <span className="text-muted">
                      Converted base:{' '}
                      <strong className="font-mono text-fg">
                        {formatMoney(previewBase, kitty?.baseCurrency ?? 'AUD')}
                      </strong>
                    </span>
                    {previewSplit.error ? (
                      <span className="text-xs text-danger-11">{previewSplit.error}</span>
                    ) : (
                      <span className="text-xs text-muted">
                        Largest-remainder split verified ({previewSplit.rows.length} shares sum exactly)
                      </span>
                    )}
                  </div>
                )}

                {error && <InlineError error={error} />}

                <div className="flex justify-end">
                  <Button type="submit" disabled={submitting || kitty?.closed}>
                    {submitting ? 'Spiking receipt…' : 'Add expense'}
                  </Button>
                </div>
              </form>
            </Section>

            <Section title="Spiked receipts">
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Date</Th>
                      <Th>Description</Th>
                      <Th>Paid by</Th>
                      <Th>Split</Th>
                      <Th numeric>Original</Th>
                      <Th numeric>Base ({kitty?.baseCurrency ?? 'AUD'})</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {expenses.map((e) => {
                      const base = computeBaseAmount(e.amount, e.tipPct, e.fxRate);
                      return (
                        <Tr key={e.id}>
                          <Td className="font-mono text-xs text-muted">{e.occurredAt.slice(0, 10)}</Td>
                          <Td className="font-medium">{e.title}</Td>
                          <Td>{memberById.get(e.paidById)?.displayName ?? '—'}</Td>
                          <Td>
                            <Badge tone="neutral">{e.splitMode}</Badge>
                          </Td>
                          <Td numeric>
                            {formatMoney(e.amount, e.currency)}
                            {e.tipPct > 0 ? ` +${Math.round(e.tipPct * 100)}%` : ''}
                          </Td>
                          <Td numeric className="font-semibold">
                            {formatMoney(base, kitty?.baseCurrency ?? 'AUD')}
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
